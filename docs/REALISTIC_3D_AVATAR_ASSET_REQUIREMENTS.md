# LawSense realistic 3D Guide — character asset

## Runtime contract

The renderer is a client-only Three.js scene and loads one same-origin glTF 2.0 binary model:

`public/models/lawsense-guide.glb`

Local developer configuration in the uncommitted `.env.local`:

```dotenv
NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER=realistic-3d
NEXT_PUBLIC_LAWSENSE_3D_AVATAR_MODEL_URL=/models/lawsense-guide.glb
```

The 3D renderer is opt-in; the default remains the illustrated Guide. A missing model or WebGL failure falls back to the existing illustration. The model is served from the LawSense origin; the browser does not call an external avatar provider.

## Model generator and licensing

The prototype character is generated locally in CI with [Ara 3D Gen](https://github.com/olatunde85/3d-gen), pinned to CLI version `0.30.0`. The generator is MIT-licensed. Its character assets derive from MakeHuman data released under CC0 1.0; the included CMU motion-capture clips may be used commercially under the CMU data terms, including the acknowledgement in the licence.

The generated licence is kept in `public/models/ARA3D_LICENSE.txt`. The exact character input is versioned at `assets/avatar/lawsense-guide.json`, so the character can be regenerated and reviewed. The CI workflow is `.github/workflows/build-guide-avatar.yml`; it caches the generator's local character data and exports the GLB, licence and source parameters.

The base uses Ara's Asian female skin/feature assets as an approximate starting point. The generator does not provide a specifically Indian character preset, so the result must not be described as a culturally exact Indian likeness. The visual identity, complexion and other appearance details should be checked against the generated preview on a real browser/device before the model is enabled by default.

## Generated prototype profile

- Adult female professional character based on the Ara 3D Gen `The Power Lawyer` preset.
- 34-year-old setting, dark-brown eyes and tied-back dark hair.
- Navy professional suit; restrained makeup and neutral default expression.
- Full character rig with 164 skin joints, including head/jaw/eye support.
- Facial blend shapes for expressions and blinking, plus all 14 Oculus/Meta speech visemes.
- Animation clips: Idle, Talk, Talk with gestures and Look around.
- Medium detail export. The committed GLB measures 54,388 triangles and 7.55 MB (7.20 MiB), with 164 skin joints.

The 5 MB target is a mobile optimization guideline, not a strict build failure. The current 7.55 MB prototype is suitable for initial visual testing but should be profiled on lower-spec devices before enabling it by default.

## Speech animation contract

The GLB provides the 14 standard speech shapes: `viseme_PP`, `viseme_FF`, `viseme_TH`, `viseme_DD`, `viseme_kk`, `viseme_CH`, `viseme_SS`, `viseme_nn`, `viseme_RR`, and the vowels `viseme_aa`, `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`.

The renderer maps LawSense's typed viseme cues to these exact targets and blends shape changes instead of switching abruptly. When no timed cue is available, it uses a restrained jaw-motion fallback. Do not describe that fallback as phoneme-accurate lip-sync.

## Validation and enabling

Run:

```bash
npm ci
npm run test:avatar
npm run validate:avatar-model
npm run lint
npm run build
```

For local visual testing, set the two environment variables above and open the dedicated Guide/voice workspace. Test idle, listening, thinking, talking, interruption and reduced-motion behavior. Rename the GLB or disable WebGL to confirm the illustrated fallback and all text/voice controls still work.

Do not set `NEXT_PUBLIC_LAWSENSE_AVATAR_RENDERER=realistic-3d` in a public deployment until the browser and mobile performance gates have passed. Camera stays off; microphone remains opt-in; women’s-safety routes and the legal/action permission boundaries remain unchanged.


## Secondary comparison asset: Rocketbox Sophia

The internal-only visual preview now includes a locally hosted Rocketbox Sophia formal GLB derived from Avatar Studio and Microsoft Rocketbox assets. It is 11,097,332 bytes, approximately 14,682 triangles, has 52 ARKit blendshapes across four facial meshes, a skinned head/jaw/eye rig, and 13 baked motion clips.

The candidate is not the production default. Its larger transfer size, face/material realism, expression quality and performance on lower-end devices still require visual and device review. The Ara character remains the default until a measured comparison justifies a change. Runtime loading is same-origin; both MIT license notices are included alongside the asset.


## Comparison asset provenance

The locally hosted Sophia GLB is pinned to Avatar Studio commit `2fd9ec82fbe1613d40ae38aadcca3f410725f740`, source file `models/sophia_formal.glb` (Git blob `6301b282f68fd1f95f2e461313666647db3cd56a`). The download workflow verifies its exact 11,097,332-byte size before it is committed. The Avatar Studio MIT license and Microsoft Rocketbox MIT third-party notice are stored as separate files beside the GLB. No third-party runtime URL is used.
