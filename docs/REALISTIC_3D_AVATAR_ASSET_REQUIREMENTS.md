# LawSense realistic 3D Guide — asset requirements

## Runtime contract

The renderer is implemented as a client-only Three.js scene and loads one same-origin glTF 2.0 binary model. The default path is:

`public/models/lawsense-guide.glb`

Configuration in the local, uncommitted `.env.local` file:

```dotenv
NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER=realistic-3d
NEXT_PUBLIC_LAWSENSE_3D_AVATAR_MODEL_URL=/models/lawsense-guide.glb
```

Restart the Next.js development server after changing either public environment variable. The renderer deliberately rejects remote and protocol-relative model URLs so it does not silently send browser requests to a third-party asset host.

Until the model is placed in `public/models`, or when WebGL/model loading fails, the existing illustrated Guide remains visible. The default renderer mode remains `illustrated`.

## Required model characteristics

The target is a realistic, professional female human character suitable for a calm legal-consultation experience—not a low-poly game NPC, robot, fantasy character, or decorative mascot.

Recommended asset profile:

- glTF 2.0 GLB, ideally 2–5 MB after optimization.
- Adult humanoid with believable proportions, PBR skin/hair/clothing materials and a professional, culturally appropriate outfit.
- A head/neck rig and a jaw bone when available.
- Optional facial morph targets with recognizable names for blink, smile, frown, jaw-open and visemes (A, E, I, O, U, M, FV, L).
- Animation clips with stable names such as Idle, Talk, Listen/Look and Thoughtful.
- No remote texture dependencies; pack textures into the GLB.
- Clear rights for commercial use, modification and redistribution. Keep the exact license and copyright notices beside the model.

The renderer supports both named animation clips and restrained procedural gaze/blink/jaw fallbacks. A model without facial morph targets will not produce phoneme-accurate lip-sync; do not claim that it does.

## Asset review notes

A candidate listing, [Female Adult 12 from models.codelove.in](https://models.codelove.in/models/female-adult-12/), advertises a 953 KB GLB, 8,774 triangles, an 80-bone biped rig, five 1024 px PBR textures and ten animation clips under an MIT license. However, the page describes it as low-poly and does not establish facial viseme morph targets. It is therefore a possible renderer smoke-test asset, not the final LawSense lawyer character.

The exact model must be visually inspected in Blender or a GLB viewer and its downloaded license retained before it is adopted. Do not modify or redistribute a downloaded asset without preserving its license terms.

## Manual verification checklist

1. Put the approved GLB and its license in `public/models/`.
2. Set the two local environment variables above.
3. Run `npm ci`, `npm run test:avatar`, `npm run lint` and `npm run build`.
4. Start the app and open the dedicated Guide/voice workspace.
5. Test idle, listening, thinking, speaking, interruption and reduced-motion states.
6. Disable WebGL or temporarily rename the GLB. Confirm that the illustrated Guide appears and text/voice functions remain usable.
7. Test at desktop and mobile breakpoints, and inspect GPU/memory use on the lower-spec target device.
8. Confirm that all files remain same-origin and no camera permission is requested.
