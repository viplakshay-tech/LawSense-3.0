import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const renderer = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRenderer.jsx', import.meta.url), 'utf8');
const contract = await readFile(new URL('../../components/guide-presence/presentation-contract.ts', import.meta.url), 'utf8');
const preview = await readFile(new URL('../../app/dev/avatar-preview/AvatarPreviewClient.tsx', import.meta.url), 'utf8');
const camera = await readFile(new URL('../../components/guide-presence/avatar/camera-framing.ts', import.meta.url), 'utf8');

test('ordinary spoken responses use the settled Talk clip, not the broad gesture loop', () => {
  assert.match(renderer, /return props\.gestureHint === 'open-palm'\s*\? \/talk\.\*gesture\|gesture\.\*talk\/i\s*: \/\^talk\(\?!\.\*gesture\)\/i/);
  assert.match(renderer, /const settledTalk = animations\.find\(\(candidate\) => \/\^talk\(\?!\.\*gesture\)\/i\.test\(candidate\.name\)\)/);
  assert.match(contract, /SPEAKING:[\s\S]*?gestureHint: 'none'/);
});

test('the open-palm animation is reserved for the deliberate next-step presentation hint', () => {
  assert.match(contract, /ACTION_REQUIRED:[\s\S]*?gestureHint: 'open-palm'/);
  assert.match(renderer, /if \(props\.gestureHint === 'open-palm'\)/);
  assert.match(preview, /state: 'ACTION_REQUIRED', label: 'Next step'/);
  assert.match(preview, /state === 'SPEAKING' \|\| state === 'ACTION_REQUIRED'/);
});

test('hero framing is tighter for conversation and widens during open-palm gestures', () => {
  assert.match(camera, /hero: \{ objectHeight: 0\.82, targetY: 0\.72, objectWidthScale: 0\.82/);
  assert.match(camera, /if \(gestureHint !== 'open-palm'\) return preset/);
  assert.match(camera, /objectWidthScale: 1/);
  assert.match(renderer, /objectWidth: modelSize\.x \* scale \* framing\.objectWidthScale/);
  assert.match(renderer, /if \(framingSignature !== lastFramingSignature\) updateCameraFraming\(\)/);
});
