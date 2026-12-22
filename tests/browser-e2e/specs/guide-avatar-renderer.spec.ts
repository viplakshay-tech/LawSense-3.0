import { expect, test } from '@playwright/test';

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
