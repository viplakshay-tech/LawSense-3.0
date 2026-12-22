import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { buildSegments } from "../../components/voice/viseme-runtime/coarticulation.ts";
import { parseVisemeModel } from "../../components/voice/viseme-runtime/visemeModel.ts";
import {
  analyzeAudioBufferForVisemes,
  getGuideVisemeWeights,
  LOCAL_AUDIO_VISEME_MODEL_URL,
} from "../../components/voice/viseme-runtime/audio-viseme.ts";

const voiceOutput = await readFile(new URL("../../components/voice/VoiceOutput.tsx", import.meta.url), "utf8");
const renderer = await readFile(new URL("../../components/guide-presence/avatar/Realistic3DAvatarRenderer.jsx", import.meta.url), "utf8");
const avatarTypes = await readFile(new URL("../../components/guide-presence/avatar/types.ts", import.meta.url), "utf8");
const runtimeSource = await readFile(new URL("../../components/voice/viseme-runtime/audio-viseme.ts", import.meta.url), "utf8");

const modelBytes = await readFile(new URL("../../public/models/viseme-model.bin", import.meta.url));
const modelBuffer = modelBytes.buffer.slice(modelBytes.byteOffset, modelBytes.byteOffset + modelBytes.byteLength);
const model = parseVisemeModel(modelBuffer);

test("the pinned local model is valid and has the expected 16 kHz, 22-class format", () => {
  assert.equal(LOCAL_AUDIO_VISEME_MODEL_URL, "/models/viseme-model.bin");
  assert.equal(modelBytes.length, 1_040_276);
  assert.equal(model.SR, 16_000);
  assert.equal(model.classes, 22);
  assert.ok(model.tensors["inp.weight"] instanceof Float32Array);
  assert.ok(model.tensors["out.weight"] instanceof Float32Array);
});

test("model inference handles decoded audio and can stop between chunks", async () => {
  const samples = new Float32Array(16_000);
  const audio = {
    length: samples.length,
    numberOfChannels: 1,
    sampleRate: 16_000,
    getChannelData: () => samples,
  };
  assert.equal(await analyzeAudioBufferForVisemes(audio, model, () => true), null);
  const segments = await analyzeAudioBufferForVisemes(audio, model);
  assert.ok(Array.isArray(segments));
  assert.ok(segments.every((segment) => Number.isFinite(segment.start) && segment.end >= segment.start));
});

test("coarticulation produces shaped bilabial closures and vowel openings for the Guide", () => {
  const segments = buildSegments([
    { id: 21, ms: 0 },
    { id: 0, ms: 180 },
    { id: 2, ms: 240 },
  ]);
  const closure = getGuideVisemeWeights(segments, 40);
  const vowel = getGuideVisemeWeights(segments, 280);
  assert.ok((closure.M ?? 0) > 0.5);
  assert.ok((vowel.A ?? 0) > 0.5);
});

test("local voice output decodes and analyses audio before playback, then follows its playback clock", () => {
  assert.match(voiceOutput, /decodeAudioData/);
  assert.match(voiceOutput, /loadLocalVisemeModel/);
  assert.match(voiceOutput, /analyzeAudioBufferForVisemes/);
  assert.match(voiceOutput, /getGuideVisemeWeights/);
  assert.match(voiceOutput, /startAmplitudeTracking\(player, amplitudeContext, visemeSegments\)/);
  assert.match(voiceOutput, /player\.currentTime \* 1000/);
  assert.match(voiceOutput, /estimateMouthOpenFromSamples/);
  assert.match(avatarTypes, /visemeWeights\?: Readonly<Partial<Record<AvatarViseme, number>>>/);
  assert.match(renderer, /current\.speechTiming\?\.visemeWeights/);
  assert.match(renderer, /inferredPatterns\?\.some\(\(pattern\) => pattern\.test\(name\)\)/);
});

test("the runtime is same-origin and does not make remote model requests", () => {
  assert.match(runtimeSource, /LOCAL_AUDIO_VISEME_MODEL_URL = "\/models\/viseme-model\.bin"/);
  assert.doesNotMatch(runtimeSource, /https?:\/\//);
});
