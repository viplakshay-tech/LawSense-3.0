import type { AvatarAdapter } from './types';

export type AvatarRendererMode = 'illustrated' | 'realistic-3d';

export interface AvatarAdapterSelection {
  mode: AvatarRendererMode;
  realistic3dAdapter?: AvatarAdapter | null;
  /** The caller supplies the existing illustrated adapter as the safe fallback. */
  fallbackAdapter: AvatarAdapter;
}

export interface AvatarAdapterSelectionResult {
  adapter: AvatarAdapter;
  requestedMode: AvatarRendererMode;
  activeMode: AvatarRendererMode;
  fallbackReason?: 'renderer-unavailable';
}

/**
 * Resolve a requested renderer without making the 3D engine a hard dependency.
 * The caller supplies the existing illustrated renderer as the fallback until
 * a licensed, tested realistic 3D adapter is available.
 */
export function selectAvatarAdapter({
  mode,
  realistic3dAdapter,
  fallbackAdapter,
}: AvatarAdapterSelection): AvatarAdapterSelectionResult {
  if (mode === 'realistic-3d') {
    if (realistic3dAdapter?.kind === 'human-avatar-engine') {
      return {
        adapter: realistic3dAdapter,
        requestedMode: mode,
        activeMode: 'realistic-3d',
      };
    }

    return {
      adapter: fallbackAdapter,
      requestedMode: mode,
      activeMode: 'illustrated',
      fallbackReason: 'renderer-unavailable',
    };
  }

  return {
    adapter: fallbackAdapter,
    requestedMode: mode,
    activeMode: 'illustrated',
  };
}
