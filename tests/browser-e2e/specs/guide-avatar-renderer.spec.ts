import { expect, test } from '@playwright/test';

function createTestSpeechWav(durationSeconds = 2.6, sampleRate = 16_000): Buffer {
  const sampleCount = Math.floor(durationSeconds * sampleRate);
  const dataBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);

  for (let index = 0; index < sampleCount; index += 1) {
    const time = index / sampleRate;
    const envelope = 0.12 + 0.08 * Math.max(0, Math.sin(2 * Math.PI * 2.4 * time));
    const fundamental = Math.sin(2 * Math.PI * 145 * time);
    const formantOne = Math.sin(2 * Math.PI * 720 * time) * 0.65;
    const formantTwo = Math.sin(2 * Math.PI * 1_240 * time) * 0.38;
    const formantThree = Math.sin(2 * Math.PI * 2_450 * time) * 0.2;
    const sample = Math.max(-1, Math.min(1, (fundamental + formantOne + formantTwo + formantThree) * envelope));
    wav.writeInt16LE(Math.round(sample * 32_767), 44 + index * 2);
  }

  return wav;
}

test('the gated 3D lawyer preview loads the local GLB and renders state changes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const modelResponse = page.waitForResponse((response) =>
    response.url().endsWith('/models/lawsense-guide.glb') && response.request().method() === 'GET',
  );

  await page.goto('/dev/avatar-preview');
  await expect(page.getByRole('heading', { name: 'Realistic 3D lawyer preview' })).toBeVisible();

  const response = await modelResponse;
  expect(response.ok()).toBe(true);

  const stage = page.getByTestId('avatar-preview-stage');
  const renderer = stage.locator('.ls-guide-3d-avatar__surface');
  await expect(renderer).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });

  const canvas = renderer.locator('canvas.ls-guide-3d-avatar__canvas');
  await expect(canvas).toBeVisible();
  const canvasSize = await canvas.evaluate((element: HTMLCanvasElement) => ({
    width: element.width,
    height: element.height,
  }));
  expect(canvasSize.width).toBeGreaterThan(100);
  expect(canvasSize.height).toBeGreaterThan(100);

  await page.screenshot({ path: 'test-results/guide-avatar-3d-idle.png', fullPage: false });

  await page.getByRole('button', { name: 'Listening' }).click();
  await expect(stage.locator('.ls-guide-presence__presence')).toHaveAttribute('data-state', 'LISTENING');

  await page.getByRole('button', { name: 'Speaking' }).click();
  await expect(stage.locator('.ls-guide-presence__presence')).toHaveAttribute('data-state', 'SPEAKING');
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true');
  await page.screenshot({ path: 'test-results/guide-avatar-3d-speaking.png', fullPage: false });

  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(stage.locator('.ls-guide-presence__presence')).toHaveAttribute('data-state', 'ACTION_REQUIRED');
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true');
  await page.screenshot({ path: 'test-results/guide-avatar-3d-open-palm.png', fullPage: false });

  await page.getByRole('button', { name: 'Ready' }).click();
  await expect(stage.locator('.ls-guide-presence__presence')).toHaveAttribute('data-state', 'IDLE');

  const rocketboxResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/models/lawsense-guide-rocketbox-sophia.glb') && response.request().method() === 'GET',
  );
  await page.getByRole('button', { name: 'Rocketbox Sophia' }).click();
  const rocketboxResponse = await rocketboxResponsePromise;
  expect(rocketboxResponse.ok()).toBe(true);
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await page.screenshot({ path: 'test-results/guide-avatar-rocketbox-idle.png', fullPage: false });

  await page.getByRole('button', { name: 'Speaking' }).click();
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true');
  await page.screenshot({ path: 'test-results/guide-avatar-rocketbox-speaking.png', fullPage: false });

  const araResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/models/lawsense-guide.glb') && response.request().method() === 'GET',
  );
  await page.getByRole('button', { name: 'Ara 3D avatar' }).click();
  expect((await araResponsePromise).ok()).toBe(true);
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
});


test('the gated Guide preview plays local TTS and loads its same-origin viseme model', async ({ page }) => {
  const wav = createTestSpeechWav();
  await page.route('**/api/cases/voice/status', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      speechToTextAvailable: false,
      languageDetectorAvailable: false,
      textToSpeechAvailable: true,
      textToSpeechProcessingLocation: 'local',
      processingLocation: 'local',
    }),
  }));
  await page.route('**/api/cases/voice/synthesize', (route) => route.fulfill({
    status: 200,
    contentType: 'audio/wav',
    body: wav,
  }));

  const modelResponse = page.waitForResponse((response) =>
    response.url().endsWith('/models/viseme-model.bin') && response.request().method() === 'GET',
  );

  await page.goto('/dev/avatar-preview');
  await expect(page.getByRole('heading', { name: 'Realistic 3D lawyer preview' })).toBeVisible();
  const stage = page.getByTestId('avatar-preview-stage');
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await expect(page.getByText('Ready · local speech')).toBeVisible({ timeout: 10_000 });

  const rocketboxModelResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/models/lawsense-guide-rocketbox-sophia.glb') && response.request().method() === 'GET',
  );
  await page.getByRole('button', { name: 'Rocketbox Sophia' }).click();
  const rocketboxModelResponse = await rocketboxModelResponsePromise;
  expect(rocketboxModelResponse.ok()).toBe(true);
  expect((await rocketboxModelResponse.body()).byteLength).toBe(11_097_332);
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });

  await page.getByRole('button', { name: 'Play response' }).click();
  const response = await modelResponse;
  expect(response.ok()).toBe(true);
  expect((await response.body()).byteLength).toBe(1_040_276);

  await expect(page.getByText('Speaking response')).toBeVisible({ timeout: 10_000 });
  const signal = page.getByTestId('avatar-preview-speech-signal');
  await expect(signal).toHaveAttribute('data-source', 'viseme-model', { timeout: 10_000 });
  await expect(page.getByText('Ready · local speech')).toBeVisible({ timeout: 15_000 });
  await expect(signal).toHaveAttribute('data-source', 'none');
  await expect(page.locator('p[role="alert"]')).toHaveCount(0);
});

test('the 3D lawyer remains correctly framed in a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dev/avatar-preview');
  await expect(page.getByRole('heading', { name: 'Realistic 3D lawyer preview' })).toBeVisible();

  const stage = page.getByTestId('avatar-preview-stage');
  await expect(stage.locator('.ls-guide-3d-avatar__surface')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await expect(stage.locator('canvas.ls-guide-3d-avatar__canvas')).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport);
});


test('the 3D Guide keeps its illustrated fallback when the local model cannot be loaded', async ({ page }) => {
  await page.route('**/models/lawsense-guide.glb', (route) => route.fulfill({
    status: 503,
    contentType: 'text/plain',
    body: 'Synthetic model fetch failure for fallback coverage.',
  }));

  await page.goto('/dev/avatar-preview');
  await expect(page.getByRole('heading', { name: 'Realistic 3D lawyer preview' })).toBeVisible();

  const stage = page.getByTestId('avatar-preview-stage');
  const renderer = stage.locator('.ls-guide-3d-avatar__surface');
  await expect(renderer).toHaveAttribute('data-ready', 'false');
  await expect(stage.locator('.ls-guide-3d-avatar__fallback svg')).toBeVisible();
  await expect(renderer.locator('canvas')).toHaveCount(0);
});

test('the 3D Guide stops its render loop and shows the fallback after WebGL context loss', async ({ page }) => {
  await page.goto('/dev/avatar-preview');
  await expect(page.getByRole('heading', { name: 'Realistic 3D lawyer preview' })).toBeVisible();

  const stage = page.getByTestId('avatar-preview-stage');
  const renderer = stage.locator('.ls-guide-3d-avatar__surface');
  await expect(renderer).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });

  const canvas = renderer.locator('canvas.ls-guide-3d-avatar__canvas');
  const prevented = await canvas.evaluate((element: HTMLCanvasElement) => {
    const event = new Event('webglcontextlost', { cancelable: true });
    const notCanceled = element.dispatchEvent(event);
    return !notCanceled && event.defaultPrevented;
  });
  expect(prevented).toBe(true);

  await expect(renderer).toHaveAttribute('data-ready', 'false');
  await expect(stage.locator('.ls-guide-3d-avatar__fallback svg')).toBeVisible();
});
