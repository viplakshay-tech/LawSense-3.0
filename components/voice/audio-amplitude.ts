/**
 * Convert Web Audio time-domain samples into a restrained mouth-open amount.
 * This is an amplitude envelope, not phoneme or viseme recognition.
 */
export function estimateMouthOpenFromSamples(samples: ArrayLike<number>): number {
  if (!samples || samples.length === 0) return 0;

  let squareSum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Number(samples[index]);
    const boundedSample = Number.isFinite(sample)
      ? Math.max(0, Math.min(255, sample))
      : 128;
    const centered = (boundedSample - 128) / 128;
    squareSum += centered * centered;
  }

  const rms = Math.sqrt(squareSum / samples.length);
  const activity = Math.max(0, Math.min(1, (rms - 0.012) / 0.22));
  return Math.min(0.78, Math.pow(activity, 0.72) * 0.78);
}
