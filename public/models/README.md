# LawSense avatar model assets

Place the approved, locally licensed character model here:

- File: `lawsense-guide.glb`
- Format: glTF 2.0 binary (GLB)
- Target: one optimized adult human character, upper-body presentation compatible
- Recommended budget: 5 MB or less after texture optimization
- Rig: named head/neck/jaw bones where possible
- Facial rig: optional but strongly preferred; provide named morph targets for blink and speech visemes
- Animation clips: idle, talk/speak, listening/look, thoughtful, and optional nod
- Licensing: include the complete license and required copyright notices in this directory

The application does not bundle a third-party character by default. Until the approved model is added, the 3D renderer safely displays the existing illustrated Guide.

The renderer reads `NEXT_PUBLIC_LAWSENSE_3D_AVATAR_MODEL_URL`. The value must be a same-origin path beginning with one slash. If omitted, it uses `/models/lawsense-guide.glb`.

Do not remove the model's embedded license metadata or any accompanying license file.
