import type { AvatarAdapter } from './types';

export type AvatarRendererMode = 'illustrated' | 'realistic-3d';

export interface AvatarAdapterSelection {
  mode: AvatarRendererMode;
  size?: 'compact' | 'regular' | 'hero';
  realistic3dAdapter?: AvatarAdapter | null;
  /** The caller supplies the existing illustrated adapter as the safe fallback. */
  fallbackAdapter: AvatarAdapter;
}

export interface AvatarAdapterSelectionResult {
  adapter: AvatarAdapter;
  requestedMode: AvatarRendererMode;
  activeMode: AvatarRendererMode;
  fallbackReason?: 'renderer-unavailable' | 'compact-surface';
}

/**
 * Resolve a requested renderer without making the 3D engine a hard dependency.
 * The caller supplies the existing illustrated renderer as the fallback until
 * a licensed, tested realistic 3D adapter is available.
 */
export function selectAvatarAdapter({
  mode,
  size,
  realistic3dAdapter,
  fallbackAdapter,
}: AvatarAdapterSelection): AvatarAdapterSelectionResult {
  // The persistent compact Guide is mounted alongside the main workspace.
  // Keep it lightweight so one consultation does not create duplicate WebGL
  // contexts or load a second copy of the character into GPU memory.
  if (mode === 'realistic-3d' && size === 'compact') {
    return {
      adapter: fallbackAdapter,
      requestedMode: mode,
      activeMode: 'illustrated',
      fallbackReason: 'compact-surface',
    };
  }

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
