# LawSense avatar model assets

The generated prototype character is stored here:

- `lawsense-guide.glb` — local glTF 2.0 avatar model.
- `ARA3D_LICENSE.txt` — original character asset and animation licence.
- `params.json` — exact source parameters used to regenerate the model.

The generator configuration is versioned in `assets/avatar/lawsense-guide.json`; the CI workflow is `.github/workflows/build-guide-avatar.yml`.

The prototype has a full rig with 164 skin joints, 34 facial morph targets, all 14 speech visemes, and Idle, Talk, Talk with gestures and Look around animation clips. The current GLB is about 7.55 MB (7.20 MiB) and should be profiled on low-spec/mobile devices before default activation.

The renderer reads `NEXT_PUBLIC_LAWSENSE_3D_AVATAR_MODEL_URL`. This must be a same-origin public path; if omitted, it uses `/models/lawsense-guide.glb`. The 3D renderer is opt-in with `NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER=realistic-3d`. Until visual and performance acceptance gates pass, the illustrated Guide remains the default and fallback.

Do not remove the licence or source parameters when updating the asset.
