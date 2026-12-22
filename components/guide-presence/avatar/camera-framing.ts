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
  /** Horizontal coverage as a fraction of the full model width. */
  objectWidthScale: number;
  margin: number;
}

const AVATAR_CAMERA_PRESETS: Record<'compact' | 'regular' | 'hero', AvatarCameraFramingPreset> = {
  // Compact presence shows the face and shoulders, not the full character.
  compact: { objectHeight: 0.58, targetY: 0.835, objectWidthScale: 0.94, margin: 1.08 },
  // Regular presence uses a clear head-and-shoulders consultation crop.
  regular: { objectHeight: 0.78, targetY: 0.735, objectWidthScale: 0.9, margin: 1.08 },
  // Hero is deliberately closer: the face should read clearly in a video-call sized portrait.
  hero: { objectHeight: 0.82, targetY: 0.72, objectWidthScale: 0.82, margin: 1.06 },
};

/** Consultation framing presets, measured against the normalized 2.25 m rig. */
export function getAvatarCameraFramingPreset(
  size: 'compact' | 'regular' | 'hero' = 'regular',
  gestureHint: 'none' | 'gentle-nod' | 'open-palm' | 'review-document' | 'settle' = 'none',
): AvatarCameraFramingPreset {
  const preset = AVATAR_CAMERA_PRESETS[size];
  if (gestureHint !== 'open-palm') return preset;

  // An explanatory open-palm gesture needs room for the hands; expand only for that authored cue.
  return {
    ...preset,
    objectHeight: Math.max(preset.objectHeight, 1.08),
    targetY: Math.max(0.55, preset.targetY - 0.06),
    objectWidthScale: 1,
  };
}
