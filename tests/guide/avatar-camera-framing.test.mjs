import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateAvatarCameraDistance } from '../../components/guide-presence/avatar/camera-framing.ts';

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
    assert.ok(visibleHeight >= height * margin);
    assert.ok(visibleWidth >= width * margin);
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
