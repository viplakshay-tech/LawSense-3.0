# Realistic 3D Digital Lawyer — implementation status

**Working branch:** `feature/realistic3d-digital-lawyer-foundation`  
**Base:** `lawsense-3-integration`  
**Pull request:** [#61 — draft](https://github.com/viplakshay-tech/LawSense-3.0/pull/61)

## Implemented

- Three.js `0.187.0` is dynamically imported only by the client-side renderer; the renderer is lazy-loaded in its own bundle.
- The existing illustrated Guide remains the default and automatic fallback. The realistic 3D renderer is opt-in through `NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER=realistic-3d`.
- A same-origin model URL resolver prevents the avatar renderer from fetching a remote model URL.
- The versioned character input is `assets/avatar/lawsense-guide.json`; the Ara 3D Gen CLI is pinned to `0.30.0`.
- The generated GLB, original licence and exact generation parameters are committed under `public/models/`. The character-generation workflow completed successfully.
- The committed GLB measures approximately **7.55 MB (7.20 MiB)** and **54,388 triangles**. It contains one rigged skin with **164 joints**, **34 facial morph targets**, all **14 speech visemes**, and Idle, Talk, Talk with gestures and Look around clips.
- `scripts/validate-avatar-model.mjs` validates the GLB v2 structure, skin, head rig, facial morphs, visemes, animation clips and separate licence. It warns above 60,000 triangles and fails above 80,000.
- The 3D renderer maps Guide presence states, facial expression/blink morphs, gaze, animation clips, speech visemes, jaw fallback, interruption and WebGL/model-load fallback.
- Default speaking now uses the settled Talk clip instead of continuously playing the more expansive Talk-with-gestures clip. An authored open-palm hint (used for a spoken next-step prompt) deliberately selects the gesture clip and temporarily widens the camera crop.
- The hero consultation portrait uses tighter face-and-shoulder framing; it expands only while an open-palm gesture is active. Portrait framing continues to follow viewport changes and is tested across phone, square and desktop ratios.
- The persistent compact Guide remains illustrated when the 3D feature flag is enabled, avoiding a second GLB/WebGL context alongside the main consultation portrait.
- The renderer suspends its animation-frame loop while the browser tab is hidden or the avatar stage is outside the viewport, then resumes when it becomes visible again.
- Camera framing is calculated from the actual GLB bounds and viewport aspect ratio. It recalculates on resize and has unit coverage for portrait phone, square workspace and wide desktop layouts.
- Browser speech word-boundary events create **approximate** viseme timing in the shared Guide Runtime. Timing is passed to the main Guide workspace and compact persistent Guide presence, as well as the existing dedicated voice surface. Timing is cleared on interruption/end.
- Local generated-audio playback now uses a same-origin, pinned, MIT-licensed audio-to-viseme model and JALI-style coarticulation. The bundled model is 1.04 MB and its Git blob hash matches the pinned upstream revision. The model is English-trained; Hindi/Hinglish mouth shapes remain approximate. If model loading, decoding or inference fails, bounded RMS mouth-opening remains the fallback.
- The first Play action starts the local model fetch in parallel with TTS synthesis; decoded audio is then analysed in one-second yielding chunks before clip playback. The upstream project reports roughly 1% of clip duration for this analysis on its benchmark hardware; LawSense target-device latency still needs measurement.
- The main Guide speech action now reads the case-scoped English/Hindi/Hinglish preference, sets the corresponding Indian English/Hindi locale, and selects a matching installed browser voice when available.
- The separate response-playback control now uses the same English/Hindi/Hinglish locale mapping and shared language-matched voice-selection policy, including the same pitch setting for browser playback.
- Browser word-boundary timing from that response-playback control is now forwarded into the hero consultation avatar; timing is cleared on pause, completion, interruption and playback failure. Local generated audio uses the same-origin audio-to-viseme model; its English-trained output is approximate for Hindi/Hinglish, with the existing amplitude-based jaw fallback retained for failures.
- Reduced-motion mode suppresses camera-independent avatar movement and uses a neutral idle pose. Text and the existing illustrated renderer remain available if WebGL/model loading fails.
- Guide control-surface keyboard focus restoration waits for the destination page heading rather than focusing stale outgoing route content.
- Microphone capture remains explicitly user-initiated; the camera remains off. Existing transcript review/confirmation and the Guide action allowlist are unchanged.

## Verification

Latest completed quality-gates run:

- Run: [#51019322377](https://github.com/viplakshay-tech/LawSense-3.0/actions/runs/51019322377), on commit `8e8e8d9dc7dd96e6be49397e4c962f69d3525727`.
- **Frontend:** lint, Guide/voice/audio-viseme/avatar/advisory/session tests and production TypeScript build passed.
- **Backend:** Python unit and integration tests passed.
- **Android:** Capacitor sync and debug APK build passed.
- **Playwright:** the latest browser journey suite passed, including desktop/mobile avatar rendering, local GLB/licence serving, failed-model fallback, WebGL-context-loss fallback, Guide text/voice journeys and case regressions. The optional Ollama-dependent journey remains separately skipped when that local service is unavailable.

The browser run produced desktop idle and speaking screenshots in the `lawsense-browser-visual-qa` artifact. Visual review showed that the previous default speech clip used broad hand gestures even when the Guide presentation contract explicitly requested a settled pose; the renderer now reserves that animation for an authored open-palm cue. The character itself remains stylized rather than photoreal.

The local viseme model parses and runs in the browser test harness; one second of synthetic audio analysis completed in about 98 ms on the CI runner. This is a unit-test observation, not a user-device benchmark. Browser word-boundary cues remain approximate; the local audio model is English-trained and nearest-shape mapping for Hindi/Hinglish is approximate. Actual timing, output continuity and mouth-shape quality require Windows/Android target-device review.

## Remaining release gates

- Measure first-play preparation time and verify local model inference + TTS do not make the Guide feel unresponsive on the target Windows laptop and representative Android browsers.
- Confirm generated-audio playback remains audible, audio analysis stays on-device, and model/decode/inference failures retain the RMS jaw fallback.
1. Visually inspect the actual 3D character in the LawSense workspace; review head framing, expression strength, animation transitions and cultural/visual appropriateness before enabling it by default.
2. Profile GPU memory, frame rate, download/cache behavior and thermal performance on the target lower-spec Windows laptop and a representative mobile device.
3. Evaluate speech timing across English, Hindi and Hinglish. Browser word-boundary cues are only approximate; do not claim phoneme-accurate lip-sync unless a speech provider supplies reliable timed phoneme/viseme data and measurements confirm it.
4. Keep the illustrated fallback and reduced-motion support. Keep the 3D renderer opt-in until visual and device acceptance gates pass.

## Explicitly preserved

- Existing Guide Runtime, action allowlist, user confirmation and case mutation boundaries.
- Existing legal intelligence, CaseState, evidence model and Legal Twin.
- Existing women’s-safety routes and dedicated flows.
- Existing typed text and voice conversation paths if WebGL or model loading is unavailable.
- No cloud avatar service, remote character fetch, camera capture or default microphone capture is introduced.

## Deployment honesty

The current Capacitor APK remains a development connection shell that uses a computer-hosted frontend/API. It is **not** a standalone, cable-free offline Android application. This workstream does not change that status.


## Rocketbox comparison asset

A local Rocketbox Sophia formal GLB is available in the internal preview for side-by-side evaluation. It has 52 ARKit facial blendshapes, a `mixamorig:Head` skeleton joint, and 13 motion clips. The renderer supports its ARKit mouth shapes and head-bone naming. The Ara model remains the default while visual realism, expressions, 11.1 MB transfer size and mobile performance are reviewed.


## Visual/voice comparison status

The internal preview includes Rocketbox Sophia as a secondary same-origin GLB. The browser check loads both assets, records idle/speaking screenshots, switches back to Ara, and plays the synthetic local TTS response while Sophia is active to verify same-origin viseme-model loading against the 52 ARKit targets. This is software/browser coverage only; visual acceptance and low-end device performance still require review. Ara remains the default asset.
