import type { Page, Route } from '@playwright/test';
import { desktopRecording } from './recordings';

type Answer = Parameters<Route['fulfill']>[0];

export const ANY_API = '**/api/**';
export const EXPLORE_API = '**/api/imls/v2/explore-oer-exchange/';
export const RESOURCES_API = '**/api/imls/v2/resources/?*';

export const NO_RESOURCES = {
  resources: {
    items: [],
    filters: [
      { name: 'Channel', keyword: 'channel', items: [] },
      { name: 'Subject', keyword: 'subject', items: [] },
    ],
    pagination: { count: 0, numPages: 1, page: 1, perPage: 30, perPageOptions: [30] },
  },
};

// FastAPI's own example of a successful save (SaveResponse in server/schemas.py).
export const SAVED = {
  status: 'saved',
  cms_id: '6bb452d9-d7e5-4f34-a534-630dbb6d4d31',
  cms_url: 'https://repo.example.org/items/6bb452d9-d7e5-4f34-a534-630dbb6d4d31',
};

export function playRecording(page: Page, name: string, url = ANY_API): Promise<void> {
  return page.routeFromHAR(desktopRecording(name), { url });
}

// On ANY_API it answers every call, so the check on unrecorded requests in fixtures.ts no longer runs
export async function answerApi(page: Page, answer: Answer, url = ANY_API): Promise<void> {
  await page.route(url, (route) => route.fulfill(answer));
}

// Leaves every call open, so a page stays in its loading state. The call never reaches the check
// on unrecorded requests in fixtures.ts, so a test that uses this also no longer fails on a call
// that is missing from the recordings.
export async function neverAnswerApi(page: Page): Promise<void> {
  await page.route(ANY_API, () => {});
}

// Returns a function that gives the body the page sent with its last save
export async function answerSave(
  page: Page,
  { channel = '*', answer = { status: 200, json: SAVED } }: { channel?: string; answer?: Answer } = {},
): Promise<() => unknown> {
  let body: unknown;
  await page.route(`**/api/channel/${channel}/save`, async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill(answer);
  });
  return () => body;
}
