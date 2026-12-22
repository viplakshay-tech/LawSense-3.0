import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DEFAULT_AVATAR_MODEL_URL, resolveAvatarModelUrl } from '../../components/guide-presence/avatar/model-config.ts';

const surface = await readFile(new URL('../../components/guide-presence/avatar/AvatarSurface.tsx', import.meta.url), 'utf8');
const guidePresence = await readFile(new URL('../../components/guide-presence/GuidePresence.tsx', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRenderer.jsx', import.meta.url), 'utf8');
const rendererLoader = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRendererLoader.tsx', import.meta.url), 'utf8');
const avatarTypes = await readFile(new URL('../../components/guide-presence/avatar/types.ts', import.meta.url), 'utf8');
const guidePresenceTypes = await readFile(new URL('../../components/guide-presence/types.ts', import.meta.url), 'utf8');
const character = JSON.parse(await readFile(new URL('../../assets/avatar/lawsense-guide.json', import.meta.url), 'utf8'));

test('avatar model defaults to the local public model path', () => {
  assert.equal(DEFAULT_AVATAR_MODEL_URL, '/models/lawsense-guide.glb');
  assert.equal(resolveAvatarModelUrl(), DEFAULT_AVATAR_MODEL_URL);
  assert.equal(resolveAvatarModelUrl('   '), DEFAULT_AVATAR_MODEL_URL);
});

test('avatar model configuration accepts same-origin absolute paths', () => {
  assert.equal(resolveAvatarModelUrl('/models/custom-guide.glb'), '/models/custom-guide.glb');
  assert.equal(resolveAvatarModelUrl('/models/lawsense-guide-rocketbox-sophia.glb'), '/models/lawsense-guide-rocketbox-sophia.glb');
  assert.equal(resolveAvatarModelUrl('/assets/models/guide.glb?v=2'), '/assets/models/guide.glb?v=2');
});

test('avatar model configuration rejects remote and traversal paths', () => {
  assert.equal(resolveAvatarModelUrl('https://example.com/guide.glb'), null);
  assert.equal(resolveAvatarModelUrl('//example.com/guide.glb'), null);
  assert.equal(resolveAvatarModelUrl('/models/../private.glb'), null);
  assert.equal(resolveAvatarModelUrl('\\\\server\\share\\guide.glb'), null);
});

test('realistic 3D renderer remains opt-in and the illustrated renderer remains available', () => {
  assert.match(surface, /NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER/);
  assert.match(surface, /realistic3dAvatarAdapter/);
  assert.match(surface, /illustratedAvatarAdapter/);
  assert.match(guidePresence, /getConfiguredAvatarAdapter/);
});

test('3D runtime is client-only and falls back to the illustrated Guide', () => {
  assert.match(renderer, /^'use client';/);
  assert.match(renderer, /import\('three'\)/);
  assert.match(renderer, /three\/addons\/loaders\/GLTFLoader\.js/);
  assert.match(renderer, /IllustratedAvatarRenderer/);
  assert.match(renderer, /webglcontextlost/);
  assert.match(renderer, /contextLost = true;/);
  assert.match(renderer, /if \(frameId\) \{\s*cancelAnimationFrame\(frameId\)/);
  assert.match(renderer, /!renderer \|\| contextLost \|\| !pageVisible \|\| !inViewport/);
  assert.match(renderer, /pageVisible = document\.visibilityState !== 'hidden';\s*document\.addEventListener\('visibilitychange'/);
  assert.match(renderer, /document\.addEventListener\('visibilitychange'/);
  assert.match(renderer, /document\.removeEventListener\('visibilitychange'/);
  assert.match(renderer, /new IntersectionObserver/);
  assert.match(renderer, /!inViewport/);
  assert.match(renderer, /intersectionObserver\?\.disconnect\(\)/);
  assert.match(renderer, /if \(!pageVisible && frameId\)[\s\S]*?cancelAnimationFrame\(frameId\)/);
  assert.match(guidePresence, /getConfiguredAvatarAdapter\(size\)/);
  assert.match(surface, /getConfiguredAvatarAdapter\(props\.size\)/);
  assert.match(renderer, /if \(reducedMotion\) \{[\s\S]*?if \(actionChanged\) mixer\.update\(0\)/);
  assert.match(renderer, /headAppliedX = reducedMotion \? 0/);
  assert.match(avatarTypes, /mouthOpen\?: number/);
  assert.match(renderer, /amplitudeMouthOpen = typeof current\.speechTiming\?\.mouthOpen === 'number'/);
  assert.match(renderer, /Math\.max\(0, Math\.min\(0\.78, current\.speechTiming\.mouthOpen\)\)/);
  assert.match(rendererLoader, /lazy\(\(\) => import\('\.\/Realistic3DAvatarRenderer'\)\)/);
  assert.match(rendererLoader, /Suspense fallback/);
  for (const viseme of ['viseme_pp', 'viseme_ff', 'viseme_th', 'viseme_dd', 'viseme_kk', 'viseme_ch', 'viseme_ss', 'viseme_nn', 'viseme_rr', 'viseme_aa', 'viseme_e', 'viseme_i', 'viseme_o', 'viseme_u']) {
    assert.match(renderer, new RegExp(viseme, 'i'));
  }
  for (const cue of ['TH', 'DD', 'KK', 'CH', 'SS', 'NN', 'RR']) assert.match(avatarTypes, new RegExp(`'${cue}'`));
});

test('3D portrait uses a neutral three-light studio rig without an environment-map cost', () => {
  assert.match(renderer, /new THREE\.HemisphereLight\(0xf4f6ff, 0x4a5364, 1\.65\)/);
  assert.match(renderer, /new THREE\.DirectionalLight\(0xffead9, 2\.35\)/);
  assert.match(renderer, /new THREE\.DirectionalLight\(0xd7e8ff, 0\.9\)/);
  assert.match(renderer, /new THREE\.DirectionalLight\(0x9fc8df, 0\.95\)/);
  assert.match(renderer, /renderer\.toneMappingExposure = 1\.08/);
  assert.doesNotMatch(renderer, /PMREMGenerator|RoomEnvironment/);
});

test('character parameter file requests a rigged professional avatar with facial speech shapes', () => {
  assert.equal(character.kind, 'ara-character');
  assert.equal(character.preset, 'The Power Lawyer');
  assert.equal(character.params.rig, 'full');
  assert.equal(character.params.faceBones, true);
  assert.equal(character.params.faceShapes, true);
  assert.equal(character.params.speechShapes, true);
  assert.equal(character.params.animations, true);
  assert.equal(character.params.outfit, 'toigo_female_double-breasted_suit');
  assert.equal(character.params.hair, 'long01');
  assert.equal(character.params.outfitTint, '#263B55');
  assert.equal(character.params.carry, 'none');
});


test('internal preview can compare a second same-origin GLB without changing the deployment default', () => {
  assert.match(avatarTypes, /modelUrl\?: string/);
  assert.match(guidePresenceTypes, /modelUrl\?: string/);
  assert.match(guidePresence, /modelUrl=\{modelUrl\}/);
  assert.match(renderer, /props\.modelUrl \?\? configuredModelUrl/);
  assert.match(renderer, /readyModelUrl === modelUrl/);
  assert.match(renderer, /setReadyModelUrl\(modelUrl\)/);
  assert.ok(renderer.indexOf("const modelUrl = resolveAvatarModelUrl") < renderer.indexOf("const ready = readyModelUrl === modelUrl"));
});
