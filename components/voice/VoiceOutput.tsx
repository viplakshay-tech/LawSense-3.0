'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw, Volume2, X } from 'lucide-react';
import type { GuideVoiceEvent } from '@/components/guide-runtime/voice-adapter/events';
import type { AvatarSpeechTiming } from '@/components/guide-presence/avatar/types';
import { getVoiceProviderAvailability, synthesizeVoiceSpeech } from '@/lib/api';
import { createApproximateWordVisemeTiming, resolveGuideSpeechLanguage, selectGuideSpeechVoice } from './conversation';
import { estimateMouthOpenFromSamples } from './audio-amplitude';
import { analyzeAudioBufferForVisemes, getGuideVisemeWeights, loadLocalVisemeModel } from './viseme-runtime/audio-viseme';
import type { Segment } from './viseme-runtime/coarticulation';

type OutputState = 'checking' | 'ready' | 'starting' | 'speaking' | 'paused' | 'unavailable' | 'error';
type OutputMode = 'local' | 'browser' | 'unavailable';
type PlaybackEventInput =
  | { type: 'speech_started' }
  | { type: 'speech_paused' }
  | { type: 'speech_finished' }
  | { type: 'speech_cancelled' }
  | { type: 'speech_failed'; detail: string }
  | { type: 'speech_unavailable' };

interface AudioAmplitudeGraph {
  player: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
  samples: Uint8Array<ArrayBuffer>;
  frameId: number | null;
  lastPublishedAt: number;
  tick: () => void;
  visemeSegments: Segment[] | null;
}

interface VoiceOutputProps {
  text: string;
  language?: string | null;
  responseId?: string;
  onEvent?: (event: GuideVoiceEvent) => void;
  onSpeechTimingChange?: (timing: AvatarSpeechTiming | null) => void;
}

function apiLanguage(language: string | null | undefined): 'english' | 'hindi' | 'hinglish' {
  if (language === 'english' || language === 'hindi' || language === 'hinglish') return language;
  return 'hindi';
}

export default function VoiceOutput({ text, language, responseId = 'guide-response', onEvent, onSpeechTimingChange }: VoiceOutputProps) {
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const operation = useRef(0);
  const startTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onEventRef = useRef(onEvent);
  const onSpeechTimingChangeRef = useRef(onSpeechTimingChange);
  const audioContextRef = useRef<AudioContext | null>(null);
  const amplitudeGraphRef = useRef<AudioAmplitudeGraph | null>(null);
  const [state, setState] = useState<OutputState>('checking');
  const [mode, setMode] = useState<OutputMode>('unavailable');
  const [activeMode, setActiveMode] = useState<OutputMode>('unavailable');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [voiceListReady, setVoiceListReady] = useState(false);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onSpeechTimingChangeRef.current = onSpeechTimingChange;
  }, [onSpeechTimingChange]);

  const emit = (event: PlaybackEventInput) => {
    onEventRef.current?.({ ...event, responseId } as GuideVoiceEvent);
  };

  const clearStartTimer = () => {
    if (startTimer.current) clearTimeout(startTimer.current);
    startTimer.current = null;
  };

  const stopAmplitudeFrame = () => {
    const graph = amplitudeGraphRef.current;
    if (!graph) return;
    if (graph.frameId !== null) cancelAnimationFrame(graph.frameId);
    graph.frameId = null;
    onSpeechTimingChangeRef.current?.(null);
  };

  const closeAmplitudeAudio = () => {
    const graph = amplitudeGraphRef.current;
    stopAmplitudeFrame();
    if (graph) {
      try { graph.source.disconnect(); } catch { /* already disconnected */ }
      try { graph.analyser.disconnect(); } catch { /* already disconnected */ }
      amplitudeGraphRef.current = null;
    }

    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== 'closed') {
      void context.close().catch(() => undefined);
    }
    onSpeechTimingChangeRef.current?.(null);
  };

  // Called synchronously from the Play click before the local TTS request.
  // This lets browsers unlock Web Audio while user activation is still present.
  const prepareAmplitudeAudio = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const browserWindow = window as Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AudioContextConstructor = browserWindow.AudioContext ?? browserWindow.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    try {
      const context = new AudioContextConstructor();
      audioContextRef.current = context;
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
      return context;
    } catch {
      return null;
    }
  };

  const startAmplitudeTracking = (player: HTMLAudioElement, context: AudioContext, visemeSegments: Segment[] | null) => {
    if (context.state === 'closed') return;

    const existing = amplitudeGraphRef.current;
    if (existing?.player === player) {
      if (existing.frameId === null && !player.paused && !player.ended) existing.tick();
      return;
    }

    let source: MediaElementAudioSourceNode;
    try {
      source = context.createMediaElementSource(player);
    } catch {
      return;
    }

    let analyser: AnalyserNode;
    try {
      analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      // Keep the audio audible; the analyser is a parallel observation point.
      analyser.connect(context.destination);
    } catch {
      // If analyser setup fails after the media source is created, reconnect
      // the source directly so the user never loses the spoken response.
      try { source.disconnect(); } catch { /* no connection yet */ }
      try { source.connect(context.destination); } catch { /* browser Web Audio unavailable */ }
      return;
    }

    const graph: AudioAmplitudeGraph = {
      player,
      source,
      analyser,
      samples: new Uint8Array(analyser.fftSize),
      frameId: null,
      lastPublishedAt: 0,
      tick: () => undefined,
      visemeSegments,
    };

    graph.tick = () => {
      if (amplitudeGraphRef.current !== graph) return;
      if (player.paused || player.ended || context.state !== 'running') {
        graph.frameId = null;
        onSpeechTimingChangeRef.current?.(null);
        return;
      }

      analyser.getByteTimeDomainData(graph.samples);
      const now = performance.now();
      // Keep React updates around 20 Hz; the renderer interpolates between them.
      if (now - graph.lastPublishedAt >= 50) {
        graph.lastPublishedAt = now;
        const currentTimeMs = Math.max(0, player.currentTime * 1000);
        const visemeWeights = graph.visemeSegments
          ? getGuideVisemeWeights(graph.visemeSegments, currentTimeMs)
          : undefined;
        onSpeechTimingChangeRef.current?.({
          currentTimeMs,
          updatedAtMs: now,
          cues: [],
          mouthOpen: estimateMouthOpenFromSamples(graph.samples),
          ...(visemeWeights === undefined ? {} : { visemeWeights }),
        });
      }
      graph.frameId = requestAnimationFrame(graph.tick);
    };

    amplitudeGraphRef.current = graph;
    graph.tick();
  };

  const releaseAudio = () => {
    closeAmplitudeAudio();
    if (audio.current) {
      audio.current.onplay = null;
      audio.current.onpause = null;
      audio.current.onended = null;
      audio.current.onerror = null;
      audio.current.pause();
      audio.current = null;
    }
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
  };

  const browserAvailable = () =>
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  useEffect(() => {
    let active = true;
    const canSpeakInBrowser = browserAvailable();
    const synthesis = canSpeakInBrowser ? window.speechSynthesis : null;
    const refreshVoices = () => {
      const availableVoices = synthesis?.getVoices() ?? [];
      setVoices(availableVoices);
      if (availableVoices.length > 0) setVoiceListReady(true);
    };
    refreshVoices();
    synthesis?.addEventListener('voiceschanged', refreshVoices);
    const voiceListTimeout = setTimeout(() => setVoiceListReady(true), 1200);

    getVoiceProviderAvailability()
      .then((availability) => {
        if (!active) return;
        if (availability.textToSpeechAvailable && availability.textToSpeechProcessingLocation === 'local') {
          setMode('local');
          setActiveMode('local');
          setState('ready');
        } else if (canSpeakInBrowser) {
          setMode('browser');
          setActiveMode('browser');
          setState('ready');
        } else {
          setMode('unavailable');
          setActiveMode('unavailable');
          setState('unavailable');
          emit({ type: 'speech_unavailable' });
        }
      })
      .catch(() => {
        if (!active) return;
        if (canSpeakInBrowser) {
          setMode('browser');
          setActiveMode('browser');
          setState('ready');
        } else {
          setMode('unavailable');
          setActiveMode('unavailable');
          setState('unavailable');
          emit({ type: 'speech_unavailable' });
        }
      });

    return () => {
      active = false;
      operation.current += 1;
      request.current?.abort();
      request.current = null;
      clearTimeout(voiceListTimeout);
      synthesis?.removeEventListener('voiceschanged', refreshVoices);
      clearStartTimer();
      if (utterance.current || audio.current) emit({ type: 'speech_cancelled' });
      onSpeechTimingChangeRef.current?.(null);
      synthesis?.cancel();
      utterance.current = null;
      releaseAudio();
    };
    // Voice capability is detected once for this mounted output control.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = () => {
    operation.current += 1;
    onSpeechTimingChangeRef.current?.(null);
    request.current?.abort();
    request.current = null;
    clearStartTimer();
    if (browserAvailable()) window.speechSynthesis.cancel();
    const wasActive = Boolean(utterance.current || audio.current || state === 'starting');
    utterance.current = null;
    releaseAudio();
    if (wasActive) emit({ type: 'speech_cancelled' });
    setState(mode === 'unavailable' ? 'unavailable' : 'ready');
  };

  const speakInBrowser = (operationId: number) => {
    if (!browserAvailable()) return false;
    const synthesis = window.speechSynthesis;
    const nextUtterance = new SpeechSynthesisUtterance(text);
    const speechSettings = resolveGuideSpeechLanguage(apiLanguage(language));
    nextUtterance.lang = speechSettings.locale;
    nextUtterance.rate = 0.96;
    nextUtterance.pitch = 1.02;
    const matchingVoice = selectGuideSpeechVoice(voices, speechSettings.voiceLanguage);
    if (matchingVoice) nextUtterance.voice = matchingVoice;
    nextUtterance.onstart = () => {
      if (operation.current !== operationId || utterance.current !== nextUtterance) return;
      clearStartTimer();
      onSpeechTimingChangeRef.current?.(null);
      setActiveMode('browser');
      setState('speaking');
      emit({ type: 'speech_started' });
    };
    nextUtterance.onboundary = (event: SpeechSynthesisEvent) => {
      if (operation.current !== operationId || utterance.current !== nextUtterance) return;
      const timing = createApproximateWordVisemeTiming(
        text,
        event.charIndex,
        event.elapsedTime * 1000,
        performance.now(),
      );
      if (timing) onSpeechTimingChangeRef.current?.(timing);
    };
    nextUtterance.onpause = () => {
      if (operation.current !== operationId || utterance.current !== nextUtterance) return;
      setState('paused');
      onSpeechTimingChangeRef.current?.(null);
      emit({ type: 'speech_paused' });
    };
    nextUtterance.onresume = () => {
      if (operation.current !== operationId || utterance.current !== nextUtterance) return;
      setState('speaking');
      onSpeechTimingChangeRef.current?.(null);
      emit({ type: 'speech_started' });
    };
    nextUtterance.onend = () => {
      if (operation.current !== operationId || utterance.current !== nextUtterance) return;
      clearStartTimer();
      onSpeechTimingChangeRef.current?.(null);
      utterance.current = null;
      setState('ready');
      emit({ type: 'speech_finished' });
    };
    nextUtterance.onerror = (event) => {
      if (operation.current !== operationId || utterance.current !== nextUtterance) return;
      clearStartTimer();
      onSpeechTimingChangeRef.current?.(null);
      utterance.current = null;
      if (event.error === 'canceled' || event.error === 'interrupted') {
        setState('ready');
        emit({ type: 'speech_cancelled' });
        return;
      }
      const detail = 'Speech playback failed. Check your device audio and try again.';
      setError(detail);
      setState('error');
      emit({ type: 'speech_failed', detail });
    };

    utterance.current = nextUtterance;
    setActiveMode('browser');
    setState('starting');
    startTimer.current = setTimeout(() => {
      if (operation.current === operationId && utterance.current === nextUtterance) {
        synthesis.cancel();
        onSpeechTimingChangeRef.current?.(null);
        utterance.current = null;
        const detail = 'Speech did not start. Try again or read the response below.';
        setError(detail);
        setState('error');
        emit({ type: 'speech_failed', detail });
      }
    }, 6000);
    synthesis.speak(nextUtterance);
    return true;
  };

  const play = async () => {
    if (!text.trim() || mode === 'unavailable' || state === 'checking') return;
    const operationId = ++operation.current;
    request.current?.abort();
    request.current = null;
    clearStartTimer();
    if (browserAvailable()) window.speechSynthesis.cancel();
    utterance.current = null;
    releaseAudio();
    setError(null);
    onSpeechTimingChangeRef.current?.(null);

    if (mode === 'local') {
      const controller = new AbortController();
      request.current = controller;
      const amplitudeContext = prepareAmplitudeAudio();
      // Warm the same-origin model while the local TTS engine synthesizes this response.
      // This keeps the model's first-download latency out of the post-TTS analysis window.
      const localVisemeModelPromise = amplitudeContext
        ? loadLocalVisemeModel().catch(() => null)
        : null;
      setActiveMode('local');
      setState('starting');
      try {
        const audioBlob = await synthesizeVoiceSpeech(text, apiLanguage(language), controller.signal);
        if (operation.current !== operationId) return;
        request.current = null;
        let visemeSegments: Segment[] | null = null;
        if (amplitudeContext && amplitudeContext.state !== 'closed' && localVisemeModelPromise) {
          try {
            const [decodedAudio, model] = await Promise.all([
              audioBlob.arrayBuffer().then((bytes) => amplitudeContext.decodeAudioData(bytes)),
              localVisemeModelPromise,
            ]);
            if (model && operation.current === operationId && !controller.signal.aborted) {
              visemeSegments = await analyzeAudioBufferForVisemes(
                decodedAudio,
                model,
                () => operation.current !== operationId || controller.signal.aborted,
              );
            }
          } catch {
            // Keep playback available; the analyser below remains the local fallback.
            visemeSegments = null;
          }
        }
        if (operation.current !== operationId || controller.signal.aborted) return;
        const url = URL.createObjectURL(audioBlob);
        const player = new Audio(url);
        audioUrl.current = url;
        audio.current = player;
        player.onplay = () => {
          if (operation.current !== operationId || audio.current !== player) return;
          setActiveMode('local');
          onSpeechTimingChangeRef.current?.(null);
          setState('speaking');
          emit({ type: 'speech_started' });

          if (amplitudeContext && amplitudeContext.state !== 'closed') {
            const beginTracking = () => {
              if (operation.current !== operationId || audio.current !== player || player.paused) return;
              startAmplitudeTracking(player, amplitudeContext, visemeSegments);
            };
            if (amplitudeContext.state === 'running') beginTracking();
            else void amplitudeContext.resume().then(beginTracking).catch(() => undefined);
          }
        };
        player.onpause = () => {
          if (operation.current !== operationId || audio.current !== player || player.ended) return;
          setState('paused');
          stopAmplitudeFrame();
          emit({ type: 'speech_paused' });
        };
        player.onended = () => {
          if (operation.current !== operationId || audio.current !== player) return;
          releaseAudio();
          onSpeechTimingChangeRef.current?.(null);
          setState('ready');
          emit({ type: 'speech_finished' });
        };
        player.onerror = () => {
          if (operation.current !== operationId || audio.current !== player) return;
          releaseAudio();
          onSpeechTimingChangeRef.current?.(null);
          const detail = 'Local speech audio could not be played.';
          if (speakInBrowser(operationId)) {
            setError(`${detail} Using your browser voice instead.`);
          } else {
            setError(detail);
            setState('error');
            emit({ type: 'speech_failed', detail });
          }
        };
        await player.play();
      } catch (cause) {
        if (operation.current !== operationId || controller.signal.aborted) return;
        request.current = null;
        releaseAudio();
        const detail = cause instanceof Error ? cause.message : 'Local speech output failed.';
        if (speakInBrowser(operationId)) {
          setError(`${detail} Using your browser voice instead.`);
        } else {
          setError(detail);
          setState('error');
          emit({ type: 'speech_failed', detail });
        }
      }
      return;
    }

    if (!speakInBrowser(operationId)) {
      setState('unavailable');
      emit({ type: 'speech_unavailable' });
    }
  };

  const togglePause = () => {
    if (activeMode === 'local' && audio.current) {
      if (state === 'speaking') audio.current.pause();
      else if (state === 'paused') void audio.current.play();
    } else if (browserAvailable()) {
      if (state === 'speaking') window.speechSynthesis.pause();
      else if (state === 'paused') window.speechSynthesis.resume();
    }
  };

  const statusText = state === 'checking'
    ? 'Checking speech support…'
    : state === 'starting'
      ? 'Preparing speech…'
      : state === 'speaking'
        ? 'Speaking response'
        : state === 'paused'
          ? 'Speech paused'
          : state === 'unavailable'
            ? 'Speech output unavailable'
            : state === 'error'
              ? 'Playback needs attention'
              : activeMode === 'local'
                ? 'Ready · local speech'
                : voiceListReady || voices.length > 0
                  ? 'Ready · browser speech'
                  : 'Using your device voice';

  return (
    <section className="mt-7 rounded-2xl border border-violet-200 bg-violet-50/70 p-5 dark:border-violet-900/70 dark:bg-violet-950/20" aria-label="Guide response">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-violet-800 dark:text-violet-200">
        <Volume2 className="h-4 w-4" aria-hidden="true" /> Guide response
      </div>
      <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">{text}</p>

      <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400" role="status" aria-live="polite">{statusText}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {(state === 'speaking' || state === 'paused') && (
          <button type="button" onClick={togglePause} aria-label={state === 'speaking' ? 'Pause spoken response' : 'Resume spoken response'} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white">
            {state === 'speaking' ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {state === 'speaking' ? 'Pause' : 'Resume'}
          </button>
        )}
        {state !== 'speaking' && state !== 'paused' && (
          <button type="button" onClick={() => void play()} disabled={state === 'checking' || state === 'unavailable' || state === 'starting'} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white">
            {state === 'starting' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {state === 'starting' ? 'Starting…' : 'Play response'}
          </button>
        )}
        <button type="button" onClick={() => void play()} disabled={state === 'checking' || state === 'unavailable' || state === 'starting'} aria-label="Replay spoken response from the beginning" className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-zinc-300 px-4 text-sm font-medium text-zinc-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900">
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Replay
        </button>
        {(state === 'starting' || state === 'speaking' || state === 'paused') && (
          <button type="button" onClick={cancel} aria-label="Cancel spoken response" className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-zinc-300 px-4 text-sm font-medium text-zinc-700 hover:bg-white dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900">
            <X className="h-4 w-4" aria-hidden="true" /> Stop
          </button>
        )}
      </div>

      {state === 'unavailable' && <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">Your transcript and this response are still available to read. Speech synthesis is not configured here.</p>}
      {error && <p role="alert" className="mt-3 text-xs text-amber-700 dark:text-amber-300">{error}</p>}
      <p className="mt-3 text-[11px] text-zinc-500 dark:text-zinc-400">
        {activeMode === 'local'
          ? 'Spoken locally by LawSense. No audio is saved to the case.'
          : mode === 'local'
            ? 'Local speech is preferred when available. Browser speech may use a browser managed service. No audio is saved to the case.'
            : 'Spoken by your browser using its available voice. Browser speech synthesis may use a browser managed service. No audio is saved to the case.'}
      </p>
    </section>
  );
}
