# Realistic 3D Digital Lawyer — implementation status

**Working branch:** `feature/realistic3d-digital-lawyer-foundation`  
**Base:** `lawsense-3-integration`  
**Pull request:** [#61 — draft](https://github.com/viplakshay-tech/LawSense-3.0/pull/61)

## Implemented on the feature branch

- Three.js is pinned to `0.187.0` and included in both package manifest and lockfile.
- Renderer selection supports an opt-in `realistic-3d` mode through `NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER`.
- The existing illustrated renderer remains the default and runtime fallback.
- A client-only 3D renderer loads the GLB and Three.js modules after mount.
- The renderer attempts to map named animation clips to Guide states, including idle, listening, thinking and speaking.
- It supports basic morph-target matching for blink, expression and viseme cues, plus jaw-bone fallback, gaze and restrained nod behavior.
- A same-origin-only model URL resolver prevents unapproved remote model fetching.
- WebGL context loss and model load errors switch the display back to the illustrated Guide.
- Focused avatar selection/model URL tests have been added to the CI frontend quality gate.

## Not yet completed or verified

- No final lawyer character asset is bundled.
- The asset's face, clothing, hair, cultural styling, topology and facial rig have not been accepted.
- No production-grade phoneme-aligned lip-sync has been demonstrated. It depends on the actual speech provider supplying reliable viseme timings and the model exposing compatible facial controls.
- No local build, browser visual test, mobile performance test or CI success is claimed until the latest pull request workflow completes.
- The 3D renderer has not been enabled by default.

## Acceptance gates before enabling by default

- Approved, redistributable model and license are checked into `public/models/`.
- All existing Guide, case, legal, document and women-safety regression tests pass.
- The new avatar tests, lint and production build pass.
- Visual fallback is verified when WebGL or the GLB is unavailable.
- Performance and thermal behavior are checked on the lower-spec target laptop and a representative mobile device.
- The 3D mode is enabled only after those checks are reviewed.
