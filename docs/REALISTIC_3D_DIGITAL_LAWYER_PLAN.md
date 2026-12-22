# LawSense — Realistic 3D Digital Lawyer Implementation Plan

**Status:** Approved architecture and staged implementation plan. Current implementation and verification are tracked in [REALISTIC_3D_DIGITAL_LAWYER_IMPLEMENTATION_STATUS.md](./REALISTIC_3D_DIGITAL_LAWYER_IMPLEMENTATION_STATUS.md).  
**Base branch:** `lawsense-3-integration`  
**Working branch:** `feature/realistic3d-digital-lawyer-foundation`  
**Product decision:** Realistic 3D human avatar  
**Scope:** Upgrade the Guide's visual presentation while preserving existing legal, case, voice, safety, and permission boundaries.

## 1. Product objective

Evolve the current illustrated Guide into a premium, realistic 3D digital human who can visibly listen, think, speak, and respond with restrained facial expression and upper-body movement. The avatar is a presentation layer only. It must never become the source of legal reasoning, case facts, permissions, or action execution.

The experience should feel like a calm, professional video consultation, not a game character, marketing mascot, or autonomous lawyer. The interface must clearly identify the Guide as an AI legal-information assistant and must not imply that it is a licensed human lawyer.

## 2. Verified repository baseline

The implementation branch was created from the audited default branch. Relevant existing foundations:

- Next.js 16.4, React 19.3, TypeScript 5.
- `components/guide-presence/GuidePresence.tsx` owns the accessible presence surface and reduced-motion behavior.
- `components/guide-presence/avatar/AvatarSurface` and avatar types define the renderer adapter boundary.
- `IllustratedAvatarRenderer` currently renders SVG facial features and viseme-driven mouth shapes.
- `GuideRuntimeProvider`, `components/guide-runtime`, and `components/guide-actions` own state and the constrained action registry.
- `lib/guide-session.ts` provides case-scoped conversation history, generation tokens, and stale-request protection.
- `GuideConversation` and `VoiceCaseClient` already provide voice capture, transcript review, explicit confirmation, playback, and case-aware conversation integration.
- The Guide integration contract explicitly keeps the camera off by default, requires explicit microphone activation, and protects women’s-safety routes.

This document records the intended architecture and acceptance gates. The current prototype implementation is documented separately; visual, device and speech-synchronization acceptance gates remain open.

## 3. Target architecture

Keep the current presentation contract and add a renderer implementation behind it:

```text
CaseStateProvider + GuideRuntimeProvider
                 |
       Guide presence contract
                 |
        AvatarSurface adapter
          /             \
 Illustrated renderer   Realistic 3D renderer
 (existing fallback)    (new)
                           |
                3D scene + character rig
                           |
       expression / gaze / gesture / viseme cues
                           |
              WebGL renderer (client only)
```

The legal and conversation path remains separate:

```text
Text / reviewed voice transcript
              |
     existing Guide session
              |
      existing local Guide API
              |
     legal/domain services
              |
 response + allowed action proposal
              |
 existing confirmation/action registry
              |
      speech output + avatar cues
```

No avatar component may call legal APIs, mutate CaseState, select actions, or bypass the existing action registry.

## 4. 3D technology and asset strategy

### Initial implementation choice

- Use a browser-side WebGL renderer with a glTF 2.0 character asset.
- Evaluate Three.js as the low-level renderer; use React Three Fiber only if it materially simplifies lifecycle and React integration without compromising bundle size or stability.
- Keep the renderer dynamically imported so server rendering and non-WebGL routes do not load the 3D stack.
- The current prototype uses an Ara 3D Gen 0.30.0-generated glTF humanoid, with a full rig and named facial/speech morph targets. Blender may be used for future character refinement or asset optimization if profiling justifies it.
- Use a consistent animation naming contract for idle breathing, listening, thinking, speaking, gentle nod, and return-to-neutral.
- Prefer a local, versioned character asset in the repository or a documented local asset pipeline. Do not add a paid hosted avatar dependency as a runtime requirement.

### Asset acceptance requirements

The character must be original or properly licensed for redistribution and modification. Before integrating an asset, verify its license, file size, texture sizes, rig structure, morph target names, animation clips, and mobile performance. Do not use a random downloaded model with unclear rights.

### Performance fallback

If WebGL is unavailable, the context is low-memory, or the model fails to load, render the existing illustrated avatar. Never leave an empty stage. Respect `prefers-reduced-motion`; in reduced-motion mode use static or very restrained pose changes while keeping status text available.

## 5. Renderer interface

Preserve the existing `AvatarSurface` contract. Extend only where necessary with a typed renderer selection and capability/status reporting. Keep the current illustrated renderer as the default fallback.

The 3D renderer should consume presentation-only values already derived by Guide Presence:

- canonical visual state: idle, listening, thinking, speaking, clarifying, uncertain, conflict, safety, immediate danger, action required;
- speech lifecycle: idle, speaking, paused, interrupted;
- speech timing / viseme cues when available;
- expression, emotion, gaze target, gesture hint, size, and reduced-motion flag.

The renderer must not infer emotions or legal conclusions from the user's voice or case data. It only maps explicit presentation cues to animation parameters.

## 6. Facial animation and speech synchronization

Implement in stages:

1. Idle: natural blink intervals, subtle breathing, small gaze shifts, no continuous exaggerated movement.
2. Listening: attentive eye contact, occasional blink, restrained head movement.
3. Thinking: brief gaze shift and subtle posture change; avoid an artificial loading loop.
4. Speaking: drive jaw and viseme morph targets from speech timing cues when reliable cues exist.
5. Fallback lip-sync: if phoneme/viseme timing is unavailable, use conservative audio-envelope/jaw movement rather than pretending phoneme accuracy.
6. Interruption: stop speech animation immediately and return to neutral/listening state.
7. Reduced motion: suppress idle loops and large gestures.

Do not claim phoneme-accurate lip synchronization until measured against the actual speech provider and supported languages.

## 7. Voice and conversation integration

Phase one must not replace the current voice pipeline. Keep:

- explicit microphone permission and activation;
- reviewed/editable transcript before submission;
- explicit confirmation before case mutation;
- shared case-scoped session across text and voice;
- stale-response cancellation and interruption behavior;
- visible text transcript and typed input fallback;
- current speech output and error handling.

After the renderer is stable, connect speech lifecycle and viseme timing through a small typed presentation event adapter. Do not couple the 3D renderer directly to browser speech APIs, native plugins, or the local LLM provider.

## 8. Accessibility, privacy, and legal safety

- Camera remains off and is never requested by default.
- Microphone remains off until the user explicitly activates it.
- Text remains fully available; voice is optional.
- Provide accessible status text and controls independent of animation.
- Support keyboard navigation, screen readers, mobile layouts, and reduced motion.
- Do not transmit camera or microphone media to an avatar service.
- Do not add cloud avatar, cloud speech, or cloud model fallback without a separate explicit product decision.
- Keep women’s-safety pages and their dedicated flows unchanged.
- Keep all case mutations behind existing preview/review/confirmation paths.
- Clearly label the character as an AI Guide; do not imply attorney-client representation or professional licensure.

## 9. Implementation milestones

### M0 — Baseline and contract tests
- Preserve the current adapter and renderer behavior.
- Add tests for renderer selection, fallback, state mapping, and reduced motion.
- Document the character asset contract and bundle/performance budgets.

**Exit gate:** Existing Guide and voice tests pass unchanged; no safety route files are modified.

### M1 — 3D renderer proof of concept
- Add a dynamically loaded renderer shell with a deterministic loading/error fallback.
- Integrate a licensed test model only after license and rig inspection.
- Map idle/listening/thinking/speaking states to a small animation set.
- Keep the illustrated renderer available as a feature-flagged fallback.

**Exit gate:** 3D model loads on supported desktop/mobile browsers, fallback works, no hydration errors, and the Guide remains usable without WebGL.

### M2 — Character quality and interaction
- Add facial morph targets, blinking, gaze, restrained gestures, and neutral transitions.
- Validate animation across all canonical Guide states, including safety and conflict states.
- Add visual regression and reduced-motion checks.

**Exit gate:** No stuck expressions, uncontrolled animation loops, or state mismatch; accessibility text remains accurate.

### M3 — Speech synchronization
- Connect speech lifecycle to the renderer through typed presentation events.
- Add viseme timing only where supported by the speech provider.
- Handle interruption, pause, errors, and language changes.

**Exit gate:** Avatar stops speaking when audio stops; timing behavior is tested; unsupported timing uses the documented fallback.

### M4 — Product integration and performance
- Integrate the 3D renderer in the dedicated Guide/voice workspace first.
- Keep compact persistent presence and all other routes stable.
- Measure initial JS, model download, GPU memory, frame rate, and mobile thermal behavior.
- Retain illustrated fallback for constrained devices.

**Exit gate:** agreed performance budgets are met on target devices and all existing regression suites pass.

## 10. Initial quality gates

- TypeScript and ESLint pass.
- Existing `test:guide`, `test:session-restoration`, `test:api`, `test:resources`, and `test:advisory` suites pass.
- Production build succeeds.
- No changes to women’s-safety route implementation.
- No new case mutation path.
- No camera permission request.
- Microphone remains opt-in.
- 3D loading failure never blocks text or voice conversation.
- No claim of production-grade lip-sync until measured.

## 11. Out of scope for this first workstream

- Replacing the local legal intelligence engine.
- Changing case schemas or evidence semantics.
- Building an autonomous legal agent.
- Cloud-hosted avatar streaming or paid avatar subscriptions.
- Standalone on-device Android model deployment.
- Reworking women’s-safety screens.
- Generating or integrating a final character asset before the visual identity and asset license are approved.

## 12. First coding task

The initial renderer-selection boundary, client-only Three.js loader, local GLB pipeline, state/viseme mapping, speech-language integration, and resource lifecycle guards have been implemented on the working branch. Continue with the remaining acceptance work: finish CI verification, inspect the avatar visually in the actual Guide workspace, and profile frame rate, GPU memory, download/cache behavior and thermal performance on representative devices. Keep the 3D renderer opt-in until those gates pass.
