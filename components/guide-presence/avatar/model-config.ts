export const DEFAULT_AVATAR_MODEL_URL = '/models/lawsense-guide.glb';

/**
 * Avatar files are intentionally restricted to same-origin public paths.
 * The renderer must never fetch a character from an undisclosed third party.
 */
export function resolveAvatarModelUrl(value?: string | null): string | null {
  const candidate = value?.trim();
  if (!candidate) return DEFAULT_AVATAR_MODEL_URL;
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return null;
  if (candidate.includes('\\') || candidate.includes('..')) return null;
  return candidate;
}
