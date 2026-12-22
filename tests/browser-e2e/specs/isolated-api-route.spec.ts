import { expect, test, type Request, type Route } from '@playwright/test';
import { fulfillIsolatedApiRoute } from '../isolated-api-route';

function fakeRoute({
  failure,
  fulfillError,
}: {
  failure: () => { errorText: string } | null;
  fulfillError?: Error;
}): { route: Route; wasFulfilled: () => boolean } {
  let fulfilled = false;
  const request = {
    url: () => 'http://127.0.0.1:3012/api/guide/status',
    failure,
  } as unknown as Request;
  const route = {
    request: () => request,
    fetch: async () => ({ status: () => 200 }),
    fulfill: async () => {
      fulfilled = true;
      if (fulfillError) throw fulfillError;
    },
  } as unknown as Route;
  return { route, wasFulfilled: () => fulfilled };
}

test('isolated API proxy tolerates a browser request aborted during route fulfillment', async () => {
  let failureChecks = 0;
  const { route, wasFulfilled } = fakeRoute({
    failure: () => (++failureChecks >= 2 ? { errorText: 'net::ERR_ABORTED' } : null),
    fulfillError: new Error('Fetch response has been disposed'),
  });

  await expect(fulfillIsolatedApiRoute(route)).resolves.toBeUndefined();
  expect(wasFulfilled()).toBe(true);
});

test('isolated API proxy does not swallow non-abort fulfillment errors', async () => {
  const { route } = fakeRoute({
    failure: () => null,
    fulfillError: new Error('Unexpected proxy failure'),
  });

  await expect(fulfillIsolatedApiRoute(route)).rejects.toThrow('Unexpected proxy failure');
});
