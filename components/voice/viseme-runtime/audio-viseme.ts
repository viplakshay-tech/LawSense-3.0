import { buildSegments, mouthAt, type Segment } from "./coarticulation.ts";
import { VisemeDetector } from "./visemeDetector.ts";
import { parseVisemeModel, type VisemeModel } from "./visemeModel.ts";
import type { AvatarViseme } from "@/components/guide-presence/avatar/types";

/** The weights are bundled with LawSense and fetched only from this application's origin. */
export const LOCAL_AUDIO_VISEME_MODEL_URL = "/models/viseme-model.bin";

let modelPromise: Promise<VisemeModel> | null = null;

/** Load and cache the locally hosted one-megabyte viseme model. */
export async function loadLocalVisemeModel(): Promise<VisemeModel> {
  if (!modelPromise) {
    modelPromise = fetch(LOCAL_AUDIO_VISEME_MODEL_URL, { cache: "force-cache" })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Local speech model returned HTTP " + response.status + ".");
        }
        return response.arrayBuffer();
      })
      .then(parseVisemeModel)
      .catch((error: unknown) => {
        modelPromise = null;
        throw error;
      });
  }
  return modelPromise;
}

export interface DecodedSpeechBuffer {
  readonly length: number;
  readonly numberOfChannels: number;
  readonly sampleRate: number;
  getChannelData(channel: number): Float32Array;
}

/**
 * Analyse decoded audio in one-second chunks. The caller can cancel between chunks.
 * Audio samples remain in the browser; this function does not send or store audio.
 */
export async function analyzeAudioBufferForVisemes(
  buffer: DecodedSpeechBuffer,
  model: VisemeModel,
  shouldCancel: () => boolean = () => false,
): Promise<Segment[] | null> {
  if (!Number.isInteger(buffer.length) || buffer.length < 0
    || !Number.isFinite(buffer.sampleRate) || buffer.sampleRate <= 0
    || !Number.isInteger(buffer.numberOfChannels) || buffer.numberOfChannels < 1) {
    throw new RangeError("Decoded speech audio has invalid dimensions.");
  }
  if (shouldCancel()) return null;

  const mono = new Float32Array(buffer.length);
  for (let channelIndex = 0; channelIndex < buffer.numberOfChannels; channelIndex += 1) {
    const channel = buffer.getChannelData(channelIndex);
    if (channel.length !== buffer.length) {
      throw new RangeError("Decoded speech audio channel lengths do not match.");
    }
    const channelGain = 1 / buffer.numberOfChannels;
    for (let sampleIndex = 0; sampleIndex < buffer.length; sampleIndex += 1) {
      mono[sampleIndex] += channel[sampleIndex] * channelGain;
    }
  }

  const events: Array<{ id: number; ms: number }> = [];
  const detector = new VisemeDetector(model, buffer.sampleRate, 0, (event) => events.push(event));
  const chunkSize = Math.max(1, Math.round(buffer.sampleRate));
  for (let offset = 0; offset < mono.length; offset += chunkSize) {
    if (shouldCancel()) return null;
    detector.push(mono.subarray(offset, Math.min(offset + chunkSize, mono.length)));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (shouldCancel()) return null;
  detector.flush();
  return buildSegments(events);
}

const GUIDE_VISEME_NAMES: Record<string, AvatarViseme> = {
  aa: "A",
  E: "E",
  I: "I",
  O: "O",
  U: "U",
  PP: "M",
  FF: "FV",
  TH: "TH",
  DD: "DD",
  kk: "KK",
  nn: "NN",
  RR: "RR",
  CH: "CH",
  SS: "SS",
};

/** Convert the upstream Oculus/JALI weights into the Guide renderer's typed morph keys. */
export function getGuideVisemeWeights(
  segments: Segment[],
  playbackTimeMs: number,
): Partial<Record<AvatarViseme, number>> {
  if (!Number.isFinite(playbackTimeMs) || playbackTimeMs < 0) return {};
  const upstreamWeights = mouthAt(segments, playbackTimeMs);
  const guideWeights: Partial<Record<AvatarViseme, number>> = {};
  for (const [name, weight] of Object.entries(upstreamWeights)) {
    const guideName = GUIDE_VISEME_NAMES[name];
    if (!guideName || !Number.isFinite(weight)) continue;
    guideWeights[guideName] = Math.max(guideWeights[guideName] ?? 0, Math.max(0, Math.min(1, weight)));
  }
  return guideWeights;
}
