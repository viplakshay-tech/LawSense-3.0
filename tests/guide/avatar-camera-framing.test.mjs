import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { calculateAvatarCameraDistance, getAvatarCameraFramingPreset } from '../../components/guide-presence/avatar/camera-framing.ts';

const rendererSource = await readFile(new URL('../../components/guide-presence/avatar/Realistic3DAvatarRenderer.jsx', import.meta.url), 'utf8');

for (const viewport of [
  { name: 'portrait phone', aspect: 390 / 500 },
  { name: 'square workspace', aspect: 1 },
  { name: 'wide desktop', aspect: 16 / 9 },
]) {
  test(`camera framing fits the complete lawyer model on a ${viewport.name}`, () => {
    const width = 1.31;
    const height = 2.25;
    const depth = 0.56;
    const margin = 1.08;
    const fovDegrees = 36;
    const distance = calculateAvatarCameraDistance({
      aspect: viewport.aspect,
      verticalFovDegrees: fovDegrees,
      objectWidth: width,
      objectHeight: height,
      objectDepth: depth,
      margin,
    });

    const centerDistance = distance - depth / 2;
    const verticalHalfFov = fovDegrees * Math.PI / 360;
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * viewport.aspect);
    const visibleHeight = 2 * centerDistance * Math.tan(verticalHalfFov);
    const visibleWidth = 2 * centerDistance * Math.tan(horizontalHalfFov);

    assert.ok(Number.isFinite(distance));
    assert.ok(visibleHeight + 1e-8 >= height * margin);
    assert.ok(visibleWidth + 1e-8 >= width * margin);
  });
}

test('camera framing rejects invalid dimensions instead of creating an unusable camera', () => {
  assert.throws(() => calculateAvatarCameraDistance({
    aspect: 0,
    verticalFovDegrees: 36,
    objectWidth: 1,
    objectHeight: 2,
  }), RangeError);

  assert.throws(() => calculateAvatarCameraDistance({
    aspect: 1,
    verticalFovDegrees: 180,
    objectWidth: 1,
    objectHeight: 2,
  }), RangeError);
});

test('the 3D renderer applies model-bounds framing and recalculates it on resize', () => {
  assert.match(rendererSource, /calculateAvatarCameraDistance/);
  assert.match(rendererSource, /objectWidth: modelSize\.x \* scale \* framing\.objectWidthScale/);
  assert.match(rendererSource, /lastFramingSignature/);
  assert.match(rendererSource, /framingGesture = latestProps\.current\.gestureHint/);
  assert.match(rendererSource, /objectHeight: framing\.objectHeight/);
  assert.match(rendererSource, /getAvatarCameraFramingPreset\(framingSize, framingGesture\)/);
  assert.match(rendererSource, /updateCameraFraming\(\)/);
  assert.match(rendererSource, /resizeObserver = new ResizeObserver\(handleResize\)/);
});

test('consultation portrait presets zoom progressively from compact face to hero upper torso', () => {
  const compact = getAvatarCameraFramingPreset('compact');
  const regular = getAvatarCameraFramingPreset('regular');
  const hero = getAvatarCameraFramingPreset('hero');

  assert.ok(compact.objectHeight < regular.objectHeight);
  assert.ok(regular.objectHeight < hero.objectHeight);
  assert.ok(compact.targetY > regular.targetY);
  assert.ok(regular.targetY > hero.targetY);
  assert.ok(hero.objectWidthScale < regular.objectWidthScale);
  assert.equal(hero.objectWidthScale, 0.82);

  const openPalm = getAvatarCameraFramingPreset('hero', 'open-palm');
  assert.ok(openPalm.objectHeight > hero.objectHeight);
  assert.ok(openPalm.objectWidthScale > hero.objectWidthScale);
  assert.ok(openPalm.targetY < hero.targetY);

  for (const preset of [compact, regular, hero]) {
    assert.ok(Number.isFinite(preset.objectHeight) && preset.objectHeight > 0);
    assert.ok(Number.isFinite(preset.targetY));
    assert.ok(preset.margin >= 1);
  }
});
