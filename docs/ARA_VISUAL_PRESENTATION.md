# Ara Guide visual presentation

Ara remains the production 3D Guide asset. This pass improves presentation rather than swapping character models.

## Visual direction

- Midnight navy consultation surface with restrained champagne and cool-blue accents.
- A soft radial studio halo and low-contrast technical grid behind the portrait.
- A tighter, face-forward camera crop for compact and regular Guide surfaces, with the hero crop retaining the upper torso.
- Warm key light, cool fill and subtle rim light to separate skin, hair and navy fabric.
- Gentle fade/settle when the local model becomes ready; the illustrated fallback remains available during loading and on WebGL/model failure.

## Performance and accessibility

- No environment map, post-processing pass, remote asset or new rendering dependency.
- Existing 30 fps render cap, pixel-ratio cap, viewport suspension, tab-visibility suspension and WebGL fallback remain in place.
- Reduced-motion behavior remains respected.
- Existing Guide state, speech timing, viseme and interruption contracts are unchanged.

## Visual limitation

Ara is a rigged stylized 3D character, not a photoreal human. Lighting, framing and presentation can make the current asset feel more polished, but cannot add photographic skin detail or alter its underlying face geometry. A genuinely photoreal character would require a different licensed asset and a separate device-performance review.
