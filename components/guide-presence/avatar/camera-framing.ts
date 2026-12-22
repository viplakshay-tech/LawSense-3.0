export interface AvatarCameraFramingInput {
  aspect: number;
  verticalFovDegrees: number;
  objectWidth: number;
  objectHeight: number;
  objectDepth?: number;
  margin?: number;
}

/**
 * Return the camera distance needed to fit the model's bounding box in a
 * perspective camera. The depth allowance keeps the nearest surface inside
 * the framing plane after the horizontal/vertical fit has been calculated.
 */
export function calculateAvatarCameraDistance({
  aspect,
  verticalFovDegrees,
  objectWidth,
  objectHeight,
  objectDepth = 0,
  margin = 1.08,
}: AvatarCameraFramingInput): number {
  const values = [aspect, verticalFovDegrees, objectWidth, objectHeight, objectDepth, margin];
  if (!values.every(Number.isFinite)
    || aspect <= 0
    || verticalFovDegrees <= 0
    || verticalFovDegrees >= 179
    || objectWidth <= 0
    || objectHeight <= 0
    || objectDepth < 0
    || margin < 1) {
    throw new RangeError('Avatar camera framing requires positive finite dimensions, aspect ratio and field of view.');
  }

  const verticalHalfFov = verticalFovDegrees * Math.PI / 360;
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
  const verticalDistance = (objectHeight / 2) / Math.tan(verticalHalfFov);
  const horizontalDistance = (objectWidth / 2) / Math.tan(horizontalHalfFov);

  return Math.max(verticalDistance, horizontalDistance) * margin + objectDepth / 2;
}


export interface AvatarCameraFramingPreset {
  /** Vertical world-space span shown by the consultation portrait. */
  objectHeight: number;
  /** World-space Y coordinate at the center of the portrait frame. */
  targetY: number;
  margin: number;
}

const AVATAR_CAMERA_PRESETS: Record<'compact' | 'regular' | 'hero', AvatarCameraFramingPreset> = {
  // Compact presence shows the face and shoulders, not the full character.
  compact: { objectHeight: 0.58, targetY: 0.835, margin: 1.08 },
  // Regular presence uses a clear head-and-shoulders consultation crop.
  regular: { objectHeight: 0.78, targetY: 0.735, margin: 1.08 },
  // Hero presence is a close bust portrait: face, shoulders and upper chest.
  hero: { objectHeight: 0.9, targetY: 0.675, margin: 1.08 },
};

/** Consultation framing presets, measured against the normalized 2.25 m rig. */
export function getAvatarCameraFramingPreset(
  size: 'compact' | 'regular' | 'hero' = 'regular',
): AvatarCameraFramingPreset {
  return AVATAR_CAMERA_PRESETS[size];
}
