import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DEFAULT_AVATAR_MODEL_URL, resolveAvatarModelUrl } from '../../components/guide-presence/avatar/model-config.ts';

const surface = await readFile(new URL('../../components/guide-presence/avatar/AvatarSurface.tsx', import.meta.url), 'utf8');
const guidePresence = await readFile(new URL('../../components/guide-presence/GuidePresence.tsx', import.meta.url), 'utf8');
const renderer = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRenderer.jsx', import.meta.url), 'utf8');
const rendererLoader = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRendererLoader.tsx', import.meta.url), 'utf8');

test('avatar model defaults to the local public model path', () => {
  assert.equal(DEFAULT_AVATAR_MODEL_URL, '/models/lawsense-guide.glb');
  assert.equal(resolveAvatarModelUrl(), DEFAULT_AVATAR_MODEL_URL);
  assert.equal(resolveAvatarModelUrl('   '), DEFAULT_AVATAR_MODEL_URL);
});

test('avatar model configuration accepts same-origin absolute paths', () => {
  assert.equal(resolveAvatarModelUrl('/models/custom-guide.glb'), '/models/custom-guide.glb');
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
  assert.match(rendererLoader, /lazy\(\(\) => import\('\.\/Realistic3DAvatarRenderer'\)\)/);
  assert.match(rendererLoader, /Suspense fallback/);
});
