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
- The persistent compact Guide remains illustrated when the 3D feature flag is enabled, avoiding a second GLB/WebGL context alongside the main consultation portrait.
- The renderer suspends its animation-frame loop while the browser tab is hidden or the avatar stage is outside the viewport, then resumes when it becomes visible again.
- Camera framing is calculated from the actual GLB bounds and viewport aspect ratio. It recalculates on resize and has unit coverage for portrait phone, square workspace and wide desktop layouts.
- Browser speech word-boundary events create **approximate** viseme timing in the shared Guide Runtime. Timing is passed to the main Guide workspace and compact persistent Guide presence, as well as the existing dedicated voice surface. Timing is cleared on interruption/end.
- Local generated-audio playback now uses a browser Web Audio analyser to estimate a bounded RMS mouth-opening envelope. This drives the jaw fallback only; it does not infer or fabricate phoneme/viseme labels. Unsupported or failed analyser setup leaves the audio path audible and retains the renderer's existing gentle fallback.
- The main Guide speech action now reads the case-scoped English/Hindi/Hinglish preference, sets the corresponding Indian English/Hindi locale, and selects a matching installed browser voice when available.
- The separate response-playback control now uses the same English/Hindi/Hinglish locale mapping and shared language-matched voice-selection policy, including the same pitch setting for browser playback.
- Browser word-boundary timing from that response-playback control is now forwarded into the hero consultation avatar; timing is cleared on pause, completion, interruption and playback failure. Local generated audio uses the separate amplitude-only jaw envelope; it still has no aligned phoneme/viseme timestamps.
- Reduced-motion mode suppresses camera-independent avatar movement and uses a neutral idle pose. Text and the existing illustrated renderer remain available if WebGL/model loading fails.
- Guide control-surface keyboard focus restoration waits for the destination page heading rather than focusing stale outgoing route content.
- Microphone capture remains explicitly user-initiated; the camera remains off. Existing transcript review/confirmation and the Guide action allowlist are unchanged.

## Verification

Latest completed quality-gates run:

- Run: [#51014114605](https://github.com/viplakshay-tech/LawSense-3.0/actions/runs/51014114605), on commit `16c12aeebdfd4ed8a1d44a8f23878582150983ea`.
- **Frontend:** lint, legal/resource/Guide/voice/avatar/advisory/session tests and production TypeScript build passed.
- **Backend:** Python unit and integration tests passed.
- **Android:** Capacitor sync and debug APK build passed.
- **Playwright:** **39 passed, 1 skipped**. The skipped case requires the optional local Qwen/Ollama service. Desktop and mobile avatar previews, local GLB/licence serving, failed-model fallback, WebGL-context-loss fallback, Guide text/voice journeys and existing case regressions passed.

The run produced desktop idle and speaking screenshots in the `lawsense-browser-visual-qa` artifact. Visual review confirms a coherent rigged character, state-driven pose changes and usable portrait framing. The current asset remains stylized rather than photo-real; this is a visual-quality gap, not a CI failure.

Browser SpeechSynthesis word-boundary cues remain approximate rather than phoneme-accurate. Local generated audio now has amplitude-driven jaw movement using a Web Audio RMS envelope. The envelope is not phoneme recognition, and the current CI suite verifies the calculation, fallback wiring, resource cleanup contract, build and surrounding browser journeys; actual audio motion and output continuity still require target-device review.

## Remaining release gates

- Verify amplitude-driven local-audio jaw motion on the target Windows laptop and representative Android browsers; confirm audio remains audible, the analyser is released on pause/end/unmount, and unsupported Web Audio falls back cleanly.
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
