import type { Request, Route } from '@playwright/test';

/**
 * Forward same-origin /api requests to the disposable local API.
 *
 * A page can begin teardown while a background request (for example Guide
 * status polling) is still in flight. Playwright then aborts that browser
 * request and disposes the route.fetch() response. Treat only an explicitly
 * aborted/cancelled browser request as expected teardown; preserve all other
 * proxy errors so real API/test failures remain visible.
 */
export async function fulfillIsolatedApiRoute(route: Route): Promise<void> {
  const request: Request = route.request();
  const target = new URL(request.url());
  target.port = '8001';
  target.pathname = target.pathname.replace(/^\/api(?=\/|$)/, '');

  const wasCancelledByBrowser = () => {
    const errorText = request.failure()?.errorText ?? '';
    return /ERR_ABORTED|ERR_CANCELED/i.test(errorText);
  };

  try {
    const response = await route.fetch({ url: target.toString() });
    if (wasCancelledByBrowser()) return;
    await route.fulfill({ response });
  } catch (error) {
    if (wasCancelledByBrowser()) return;
    throw error;
  }
}
