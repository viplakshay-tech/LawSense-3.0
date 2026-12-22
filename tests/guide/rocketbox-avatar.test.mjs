import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const modelPath = new URL('../../public/models/lawsense-guide-rocketbox-sophia.glb', import.meta.url);
const license = await readFile(new URL('../../public/models/AVATAR_STUDIO_LICENSE.txt', import.meta.url), 'utf8');
const notices = await readFile(new URL('../../public/models/ROCKETBOX_THIRD_PARTY_NOTICES.txt', import.meta.url), 'utf8');
const bytes = await readFile(modelPath);
const document = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8').replace(/\0+$/, '').trim());

const morphNames = new Set((document.meshes ?? []).flatMap((mesh) => mesh.extras?.targetNames ?? []));
const animations = (document.animations ?? []).map((animation) => animation.name);
const joints = (document.skins ?? []).flatMap((skin) => (skin.joints ?? []).map((index) => String(document.nodes?.[index]?.name ?? '')));
const triangleCount = (document.meshes ?? []).reduce((total, mesh) => total + (mesh.primitives ?? []).reduce((subtotal, primitive) => {
  const count = document.accessors?.[primitive.indices ?? primitive.attributes?.POSITION]?.count ?? 0;
  return subtotal + ((primitive.mode ?? 4) === 4 ? Math.floor(count / 3) : 0);
}, 0), 0);

test('Rocketbox Sophia is a valid rigged local GLB within the mobile triangle ceiling', () => {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  assert.equal(document.asset?.version, '2.0');
  assert.equal(document.skins?.length, 1);
  assert.ok(triangleCount > 0 && triangleCount < 60_000);
  assert.ok(bytes.length < 12 * 1024 * 1024);
});

test('Rocketbox Sophia supplies ARKit facial controls and consultation animations', () => {
  for (const name of ['jawOpen', 'mouthClose', 'mouthPucker', 'mouthFunnel', 'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'tongueOut']) {
    assert.ok(morphNames.has(name), 'missing ARKit target: ' + name);
  }
  for (const name of ['Idle', 'Talk', 'Think']) assert.ok(animations.includes(name), 'missing motion: ' + name);
  assert.ok(joints.some((name) => /(^|:)Head$/i.test(name)));
  assert.ok(joints.some((name) => /Jaw/i.test(name)));
});

test('Rocketbox and converter licence notices are included with the distributed model', () => {
  assert.match(license, /MIT License/);
  assert.match(license, /Rohit Biradar/);
  assert.match(notices, /MIT License/);
  assert.match(notices, /Copyright \(c\) 2020 Microsoft/);
  assert.match(notices, /Rocketbox Avatar Library/);
});

test('renderer and internal preview expose a safe same-origin model comparison', async () => {
  const renderer = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRenderer.jsx', import.meta.url), 'utf8');
  const preview = await readFile(new URL('../../app/dev/avatar-preview/AvatarPreviewClient.tsx', import.meta.url), 'utf8');
  assert.match(renderer, /mouthpucker/i);
  assert.match(renderer, /tongueout/i);
  assert.ok(renderer.includes('if (!headBone && /(^|:)head$/i.test(name)) {'));
  assert.match(preview, /Rocketbox Sophia/);
  assert.ok(preview.includes('lawsense-guide-rocketbox-sophia.glb'));
});
