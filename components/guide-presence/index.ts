export { GuidePresence, default } from './GuidePresence';
export { GuideControlSurface } from './GuideControlSurface';
export { GuideConversationPanel } from './GuideControlSurface';
export { GUIDE_PRESENCE_LABELS, GUIDE_PRESENCE_STATES } from './types';
export { AvatarSurface, getConfiguredAvatarAdapter, illustratedAvatarAdapter, realistic3dAvatarAdapter } from './avatar/AvatarSurface';
export { GUIDE_PRESENTATION_CONTRACT, canonicalGuidePresenceState, getGuideStatePresentation } from './presentation-contract';
export type {
  CanonicalGuidePresenceState,
  GuidePresenceProps,
  GuidePresenceSize,
  GuidePresenceState,
} from './types';
export type { GuideStatePresentation } from './presentation-contract';
export { resolveAvatarModelUrl, DEFAULT_AVATAR_MODEL_URL } from './avatar/model-config';
export type { GuideExpression } from './avatar/types';
export type {
  AvatarAdapter,
  AvatarAdapterCapabilities,
  AvatarContext,
  AvatarContextKind,
  AvatarEmotion,
  AvatarGazeTarget,
  AvatarGestureHint,
  AvatarSpeechState,
  AvatarSpeechTiming,
  AvatarSurfaceProps,
  AvatarViseme,
  AvatarVisemeCue,
} from './avatar/types';
