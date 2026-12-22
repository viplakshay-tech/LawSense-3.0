import type { GuideAction } from '@/components/guide-runtime/types';
import type { GuideActionName } from '@/lib/api';

import type { AvatarSpeechTiming, AvatarViseme } from '@/components/guide-presence/avatar/types';

const LATIN_VISEMES: Readonly<Record<string, AvatarViseme>> = {
  a: 'A', e: 'E', i: 'I', o: 'O', u: 'U',
  m: 'M', b: 'M', p: 'M',
  f: 'FV', v: 'FV',
  l: 'L', r: 'RR', n: 'NN',
  s: 'SS', z: 'SS',
  t: 'DD', d: 'DD',
  k: 'KK', g: 'KK', c: 'KK', q: 'KK',
  j: 'CH', x: 'KK',
};

const DEVANAGARI_VISEMES: Readonly<Record<string, AvatarViseme>> = {
  'अ': 'A', 'आ': 'A', 'ा': 'A',
  'इ': 'I', 'ई': 'I', 'ि': 'I', 'ी': 'I',
  'उ': 'U', 'ऊ': 'U', 'ु': 'U', 'ू': 'U',
  'ए': 'E', 'ऐ': 'E', 'े': 'E', 'ै': 'E',
  'ओ': 'O', 'औ': 'O', 'ो': 'O', 'ौ': 'O',
  'म': 'M', 'ब': 'M', 'प': 'M',
  'फ': 'FV', 'व': 'FV',
  'ल': 'L', 'न': 'NN', 'ण': 'NN',
  'र': 'RR',
  'स': 'SS',
  'च': 'CH', 'छ': 'CH', 'ज': 'CH', 'झ': 'CH', 'श': 'CH', 'ष': 'CH',
  'क': 'KK', 'ख': 'KK', 'ग': 'KK', 'घ': 'KK',
  'थ': 'TH', 'ठ': 'TH', 'ध': 'DD', 'द': 'DD', 'ट': 'DD', 'त': 'DD', 'ड': 'DD',
};

function wordVisemes(word: string): AvatarViseme[] {
  const source = word.toLocaleLowerCase();
  const result: AvatarViseme[] = [];
  const digraphs: Readonly<Record<string, AvatarViseme>> = {
    th: 'TH', ch: 'CH', sh: 'CH', ph: 'FV', kh: 'KK',
  };

  for (let index = 0; index < source.length;) {
    const pair = source.slice(index, index + 2);
    if (digraphs[pair]) {
      result.push(digraphs[pair]);
      index += 2;
      continue;
    }

    const character = source[index];
    const viseme = LATIN_VISEMES[character] ?? DEVANAGARI_VISEMES[character];
    if (viseme) result.push(viseme);
    index += 1;
  }

  return result;
}

/**
 * Creates approximate word-level viseme cues from browser speech-boundary events.
 * SpeechSynthesis exposes word boundaries, not phoneme timings, so these cues are
 * a presentation approximation and must not be described as phoneme-accurate.
 */
export function createApproximateWordVisemeTiming(
  text: string,
  charIndex: number,
  elapsedTimeMs: number,
  updatedAtMs: number,
): AvatarSpeechTiming | null {
  if (!Number.isFinite(charIndex) || charIndex < 0 || charIndex >= text.length) return null;
  if (!Number.isFinite(elapsedTimeMs) || elapsedTimeMs < 0 || !Number.isFinite(updatedAtMs)) return null;

  const word = text.slice(charIndex).match(/^[\p{L}\p{M}]+/u)?.[0];
  if (!word) return null;

  const visemes = wordVisemes(word);
  if (visemes.length === 0) return null;

  const stepMs = Math.max(55, Math.min(90, 450 / visemes.length));
  const cues = visemes.map((viseme, index) => ({
    startMs: elapsedTimeMs + index * stepMs,
    durationMs: stepMs * 1.35,
    viseme,
  }));

  return { currentTimeMs: elapsedTimeMs, updatedAtMs, cues };
}

export type GuideConversationLanguage = 'English' | 'Hindi' | 'Hinglish';
export type GuideSessionLanguage = 'english' | 'hindi' | 'hinglish';

export interface GuideSpeechLanguageSettings {
  locale: 'en-IN' | 'hi-IN';
  voiceLanguage: GuideConversationLanguage;
}

/** Map the shared case-scoped language choice to the browser TTS locale and voice selector. */
export function resolveGuideSpeechLanguage(language: GuideSessionLanguage): GuideSpeechLanguageSettings {
  if (language === 'hindi') return { locale: 'hi-IN', voiceLanguage: 'Hindi' };
  if (language === 'hinglish') return { locale: 'hi-IN', voiceLanguage: 'Hinglish' };
  return { locale: 'en-IN', voiceLanguage: 'English' };
}

export type GuideConversationStatus =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'paused'
  | 'ended'
  | 'permission_denied'
  | 'unsupported'
  | 'error';

export interface GuideConversationPresentation {
  status: GuideConversationStatus;
  visualState: 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'CLARIFYING' | 'ACTION_REQUIRED';
  speechState: 'idle' | 'speaking' | 'paused';
  detail: string;
}

/** Resolve a model proposal only against actions currently exposed by the Guide Runtime. */
type GuideWorkspaceAction = Exclude<GuideAction, { type: 'SPEAK_RESPONSE' }>;

export function resolveGuideActionProposal(
  proposedAction: GuideActionName | null | undefined,
  availableActions: readonly GuideAction[],
): GuideWorkspaceAction | undefined {
  if (!proposedAction) return undefined;
  return availableActions.find(
    (action): action is GuideWorkspaceAction => action.type === proposedAction,
  );
}

export interface GuideSpeechVoice {
  name: string;
  lang: string;
  default?: boolean;
  voiceURI?: string;
}

/** Prefer a language-matched voice that identifies itself as feminine, when one is installed. */
export function selectGuideSpeechVoice<T extends GuideSpeechVoice>(
  voices: readonly T[],
  language: GuideConversationLanguage,
): T | undefined {
  const languagePrefix = language === 'English' ? 'en' : 'hi';
  const languageVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith(languagePrefix));
  const feminineVoice = languageVoices.find((voice) => /\b(female|feminine|woman)\b/i.test(`${voice.name} ${voice.voiceURI ?? ''}`));
  return feminineVoice ?? languageVoices.find((voice) => voice.default) ?? languageVoices[0];
}

export function guideConversationPresentation(
  status: GuideConversationStatus,
  detail?: string,
): GuideConversationPresentation {
  const state = status === 'listening'
    ? 'LISTENING'
    : status === 'processing'
      ? 'THINKING'
      : status === 'speaking'
        ? 'SPEAKING'
        : status === 'requesting_permission'
          ? 'CLARIFYING'
          : status === 'permission_denied' || status === 'unsupported' || status === 'error'
            ? 'ACTION_REQUIRED'
            : 'IDLE';

  const defaultDetail = status === 'requesting_permission'
    ? 'Waiting for the microphone permission you requested.'
    : status === 'listening'
      ? 'Listening. Nothing will be sent until you review and confirm the transcript.'
      : status === 'processing'
        ? 'Preparing a response from the local LawSense Guide.'
        : status === 'speaking'
          ? 'The Guide is speaking through the available device voice.'
          : status === 'paused'
            ? 'Your microphone is off while the transcript is ready for review.'
            : status === 'ended'
              ? 'Voice mode ended. Your draft transcript remains available.'
              : status === 'permission_denied'
                ? 'Microphone permission was denied. You can continue by typing.'
                : status === 'unsupported'
                  ? 'Live voice is not supported here. You can continue by typing.'
                  : status === 'error'
                    ? 'Voice input needs attention. Your text draft remains available.'
                    : 'Ready. Tap to speak when you are ready; the microphone stays off until then.';

  return {
    status,
    visualState: state,
    speechState: status === 'speaking' ? 'speaking' : status === 'paused' ? 'paused' : 'idle',
    detail: detail ?? defaultDetail,
  };
}

/** Builds a short, case-aware follow-up without presenting legal conclusions. */
export function createGuideConversationResponse(
  statement: string,
  openQuestion: string | undefined,
  language: GuideConversationLanguage,
): string {
  const heard = statement.trim().slice(0, 500);

  if (language === 'Hindi') {
    const nextStep = openQuestion
      ? `केस रिकॉर्ड में अभी यह सवाल खुला है: ${openQuestion}`
      : 'आप आगे क्या बताना चाहेंगे?';
    return `धन्यवाद। मैंने यह सुना: “${heard}।” ${nextStep} यह अभी ड्राफ़्ट है; केस में जोड़ने से पहले आप इसकी समीक्षा करके पुष्टि कर सकते हैं।`;
  }

  if (language === 'Hinglish') {
    const nextStep = openQuestion
      ? `Case record mein abhi yeh detail clear karni hai: ${openQuestion}`
      : 'Aap aage kya batana chahenge?';
    return `Thank you, maine yeh suna: “${heard}.” ${nextStep} Yeh abhi draft hai; case mein add karne se pehle aap review karke confirm kar sakte hain.`;
  }

  const nextStep = openQuestion
    ? `The case record still has this open question: ${openQuestion}`
    : 'What would you like me to understand next?';
  return `Thank you. I heard: “${heard}.” ${nextStep} This stays a draft until you review and confirm it.`;
}
