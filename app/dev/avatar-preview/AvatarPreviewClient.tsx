'use client';

import { useEffect, useState } from 'react';
import { GuidePresence } from '@/components/guide-presence';
import type { GuidePresenceState } from '@/components/guide-presence';
import { realistic3dAvatarAdapter } from '@/components/guide-presence/avatar/AvatarSurface';
import type { AvatarSpeechTiming } from '@/components/guide-presence/avatar/types';
import VoiceOutput from '@/components/voice/VoiceOutput';
import type { GuideVoiceEvent } from '@/components/guide-runtime/voice-adapter/events';

const PREVIEW_STATES: Array<{ state: GuidePresenceState; label: string }> = [
  { state: 'IDLE', label: 'Ready' },
  { state: 'LISTENING', label: 'Listening' },
  { state: 'THINKING', label: 'Thinking' },
  { state: 'SPEAKING', label: 'Speaking' },
  { state: 'ACTION_REQUIRED', label: 'Next step' },
  { state: 'CONFLICT', label: 'Conflict' },
  { state: 'SAFETY', label: 'Safety' },
];

const SPEECH_CUES: AvatarSpeechTiming['cues'] = [
  { startMs: 0, durationMs: 180, viseme: 'A' },
  { startMs: 180, durationMs: 180, viseme: 'M' },
  { startMs: 360, durationMs: 180, viseme: 'O' },
  { startMs: 540, durationMs: 180, viseme: 'E' },
  { startMs: 720, durationMs: 180, viseme: 'U' },
  { startMs: 900, durationMs: 180, viseme: 'FV' },
  { startMs: 1080, durationMs: 180, viseme: 'L' },
  { startMs: 1260, durationMs: 180, viseme: 'I' },
];

export default function AvatarPreviewClient() {
  const [state, setState] = useState<GuidePresenceState>('IDLE');
  const [speechTiming, setSpeechTiming] = useState<AvatarSpeechTiming>();
  const [localPlaybackActive, setLocalPlaybackActive] = useState(false);
  const [avatarModel, setAvatarModel] = useState<'ara' | 'rocketbox'>('ara');
  const modelUrl = avatarModel === 'rocketbox' ? '/models/lawsense-guide-rocketbox-sophia.glb' : undefined;

  useEffect(() => {
    if (localPlaybackActive || (state !== 'SPEAKING' && state !== 'ACTION_REQUIRED')) return;

    const startedAt = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      setSpeechTiming({
        currentTimeMs: (now - startedAt) % 1440,
        updatedAtMs: now,
        cues: SPEECH_CUES,
      });
    }, 80);
    return () => window.clearInterval(interval);
  }, [state, localPlaybackActive]);

  const speaking = state === 'SPEAKING' || state === 'ACTION_REQUIRED';

  const handlePlaybackEvent = (event: GuideVoiceEvent) => {
    if (event.type === 'speech_started') {
      setLocalPlaybackActive(true);
      setState('SPEAKING');
      return;
    }
    if (event.type === 'speech_paused') {
      setState('IDLE');
      setSpeechTiming(undefined);
      return;
    }
    if (
      event.type === 'speech_finished'
      || event.type === 'speech_cancelled'
      || event.type === 'speech_failed'
      || event.type === 'speech_unavailable'
    ) {
      setLocalPlaybackActive(false);
      setState('IDLE');
      setSpeechTiming(undefined);
    }
  };

  const speechSignalKind = speechTiming?.visemeWeights !== undefined
    ? 'viseme-model'
    : typeof speechTiming?.mouthOpen === 'number'
      ? 'rms-fallback'
      : 'none';

  return (
    <main className="min-h-screen bg-[#080c13] px-4 py-8 text-slate-100 sm:px-8">
      <div className="mx-auto grid w-full max-w-5xl gap-6">
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#d7b17c]">LawSense · Internal visual QA</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Realistic 3D lawyer preview</h1>
          <p className="max-w-2xl text-sm leading-6 text-slate-400">
            Local character asset and renderer only. This preview does not connect to case data,
            legal reasoning, microphone capture or camera input.
          </p>
        </header>

        <section className="grid gap-4 rounded-3xl border border-white/10 bg-white/[0.025] p-3 sm:p-6">
          <div data-testid="avatar-preview-stage" className="mx-auto w-full max-w-2xl">
            <GuidePresence
              avatarAdapter={realistic3dAvatarAdapter}
              modelUrl={modelUrl}
              state={state}
              speechState={speaking ? 'speaking' : 'idle'}
              speechTiming={speechTiming}
              size="hero"
              accessibleLabel={`3D preview state: ${state}`}
              detail="AI legal-information guide · visual preview"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Avatar model comparison">
            <button type="button" aria-pressed={avatarModel === 'ara'} onClick={() => { setAvatarModel('ara'); setState('IDLE'); setSpeechTiming(undefined); }} className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-medium text-slate-200 transition hover:border-[#d7b17c]/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d7b17c] aria-pressed:border-[#d7b17c] aria-pressed:bg-[#d7b17c]/10 aria-pressed:text-[#f5d8aa]">Ara 3D avatar</button>
            <button type="button" aria-pressed={avatarModel === 'rocketbox'} onClick={() => { setAvatarModel('rocketbox'); setState('IDLE'); setSpeechTiming(undefined); }} className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-medium text-slate-200 transition hover:border-[#d7b17c]/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d7b17c] aria-pressed:border-[#d7b17c] aria-pressed:bg-[#d7b17c]/10 aria-pressed:text-[#f5d8aa]">Rocketbox Sophia</button>
          </div>
          <p className="text-center text-xs text-slate-500" role="status">Asset: {avatarModel === 'ara' ? 'Ara 3D Gen — 7.55 MB · 14 Oculus visemes' : 'Rocketbox Sophia — 11.10 MB · 52 ARKit facial shapes'}</p>
          <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Avatar preview states">
            {PREVIEW_STATES.map(({ state: nextState, label }) => (
              <button
                key={nextState}
                type="button"
                aria-pressed={state === nextState}
                onClick={() => {
                  setState(nextState);
                  if (nextState !== 'SPEAKING' && nextState !== 'ACTION_REQUIRED') setSpeechTiming(undefined);
                }}
                className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-medium text-slate-200 transition hover:border-[#d7b17c]/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d7b17c] aria-pressed:border-[#d7b17c] aria-pressed:bg-[#d7b17c]/10 aria-pressed:text-[#f5d8aa]"
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-center text-xs text-slate-500" role="status" aria-live="polite">
            Current preview state: {state}. WebGL failure should leave the illustrated Guide fallback visible.
          </p>

          <section className="rounded-2xl border border-white/10 bg-black/20 p-3 sm:p-5" aria-label="Local voice and viseme QA">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Local voice · viseme QA</p>
            <VoiceOutput
              text="Hello, I am your LawSense Guide. I will explain the next step clearly."
              language="english"
              responseId="avatar-preview-local-audio"
              onEvent={handlePlaybackEvent}
              onSpeechTimingChange={(timing) => setSpeechTiming(timing ?? undefined)}
            />
            <p
              className="mt-2 text-xs text-slate-500"
              data-testid="avatar-preview-speech-signal"
              data-source={speechSignalKind}
            >
              Audio mouth signal: {speechSignalKind}
            </p>
          </section>
        </section>
      </div>
    </main>
  );
}
