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
const upstreamRevision = await readFile(new URL("../../components/voice/viseme-runtime/UPSTREAM_REVISION.txt", import.meta.url), "utf8");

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

test("the bundled model is pinned to the upstream Git blob and preserves training provenance", () => {
  assert.match(upstreamRevision, /Pinned revision: 489c0b820b15498d2a0084ed477d11a5aadb8cd0/);
  assert.match(upstreamRevision, /Model SHA \(Git blob\): 6d0b41a53c3ed1b89632045b7c63dd788f2c18ca/);
  assert.match(upstreamRevision, /LibriTTS-R/);
  assert.match(upstreamRevision, /CC BY 4\.0/);
});

test("the model parser rejects truncated headers and out-of-range tensor offsets", () => {
  assert.throws(() => parseVisemeModel(new ArrayBuffer(3)), /too small/);

  const invalidHeader = new TextEncoder().encode(JSON.stringify({
    tensors: [{ name: "oversized", shape: [4096], offset: 0 }],
  }));
  const invalid = new ArrayBuffer(4 + invalidHeader.length + 4);
  new DataView(invalid).setUint32(0, invalidHeader.length, true);
  new Uint8Array(invalid, 4, invalidHeader.length).set(invalidHeader);
  assert.throws(() => parseVisemeModel(invalid), /exceeds the bundled weight data/);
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

test("local voice output prefetches the viseme model in parallel with speech synthesis", () => {
  const warmModel = voiceOutput.indexOf("const localVisemeModelPromise = amplitudeContext");
  const synthesize = voiceOutput.indexOf("const audioBlob = await synthesizeVoiceSpeech");
  assert.ok(warmModel >= 0 && synthesize > warmModel);
  assert.match(voiceOutput, /Promise\.all\(\[\s*audioBlob\.arrayBuffer\(\)[\s\S]*?localVisemeModelPromise/);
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
