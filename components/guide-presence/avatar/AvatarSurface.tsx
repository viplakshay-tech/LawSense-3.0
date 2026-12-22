import type { AvatarAdapter, AvatarSurfaceProps } from './types';
import { IllustratedAvatarRenderer } from './IllustratedAvatarRenderer';
import Realistic3DAvatarRenderer from './Realistic3DAvatarRendererLoader';
import { selectAvatarAdapter } from './adapter-selection';

export const illustratedAvatarAdapter: AvatarAdapter = {
  id: 'lawsense-illustrated-guide',
  kind: 'illustrated',
  capabilities: {
    visemeTiming: true,
    speechInterruption: true,
    emotion: false,
    gaze: true,
    gestures: false,
    liveAudioOutput: false,
  },
  Surface: IllustratedAvatarRenderer,
};

export const realistic3dAvatarAdapter: AvatarAdapter = {
  id: 'lawsense-realistic-3d-guide',
  kind: 'human-avatar-engine',
  capabilities: {
    visemeTiming: true,
    speechInterruption: true,
    emotion: true,
    gaze: true,
    gestures: true,
    liveAudioOutput: false,
  },
  Surface: Realistic3DAvatarRenderer,
};

/**
 * The 3D presentation remains opt-in until an approved local GLB asset has
 * been added. Missing WebGL/model support is handled inside the 3D renderer.
 */
export function getConfiguredAvatarAdapter(size?: AvatarSurfaceProps['size']): AvatarAdapter {
  const requestedMode = process.env.NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER === 'realistic-3d'
    ? 'realistic-3d'
    : 'illustrated';

  return selectAvatarAdapter({
    mode: requestedMode,
    size,
    realistic3dAdapter: realistic3dAvatarAdapter,
    fallbackAdapter: illustratedAvatarAdapter,
  }).adapter;
}

/** Stable presentation boundary for swapping renderers without changing Guide Runtime. */
export function AvatarSurface({
  adapter,
  ...props
}: AvatarSurfaceProps & { adapter?: AvatarAdapter }) {
  const Renderer = (adapter ?? getConfiguredAvatarAdapter(props.size)).Surface;
  return <Renderer {...props} />;
}
