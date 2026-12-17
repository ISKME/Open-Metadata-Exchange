import {
  test as base, expect, type Page, type Request, type TestInfo,
} from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const RECORD = Boolean(process.env.E2E_API_URL);

export function desktopRecording(name: string): string {
  return path.join(import.meta.dirname, 'har', 'desktop', `${name}.har`);
}

function harFile(testInfo: TestInfo): string {
  const name = testInfo.titlePath.slice(1).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(import.meta.dirname, 'har', testInfo.project.name, `${name}.har`);
}

function isLocal(url: URL): boolean {
  return url.hostname === 'localhost';
}

// A page can still start an API request after the last one was answered, so a recording waits
// until no new request came for this long.
const RECORDING_QUIET_MS = 1_000;

type ApiRequests = { open: Set<Request>; lastStartedAt: number };

const apiRequests = new WeakMap<Page, ApiRequests>();

function trackApiRequests(page: Page): void {
  const requests: ApiRequests = { open: new Set(), lastStartedAt: Date.now() };
  apiRequests.set(page, requests);
  page.on('request', (request) => {
    if (!new URL(request.url()).pathname.startsWith('/api/')) return;
    requests.open.add(request);
    requests.lastStartedAt = Date.now();
  });
  page.on('requestfinished', (request) => requests.open.delete(request));
  page.on('requestfailed', (request) => requests.open.delete(request));
}

async function waitForApiAnswers(page: Page): Promise<void> {
  await expect.poll(() => apiRequests.get(page)?.open.size).toBe(0);
}

async function waitForQuietApi(page: Page): Promise<void> {
  await expect.poll(() => {
    const requests = apiRequests.get(page);
    if (!requests || requests.open.size > 0) return false;
    return Date.now() - requests.lastStartedAt >= RECORDING_QUIET_MS;
  }).toBe(true);
}

// A server error fails the test. A failed recording still writes its HAR file, so record again.
function collectServerErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('response', (response) => {
    if (response.url().includes('/api/') && response.status() >= 500) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  return errors;
}

// An API request with no recorded answer fails the test instead of leaving the page without
// data. Only works when routed before routeFromHAR: later routes go first, and its notFound
// 'fallback' passes the request on to this one. Channel logos and other images are not data.
async function collectUnrecordedRequests(page: Page): Promise<string[]> {
  const unrecorded: string[] = [];
  await page.route('**/api/**', (route) => {
    if (route.request().resourceType() !== 'image') unrecorded.push(route.request().url());
    return route.abort();
  });
  return unrecorded;
}

interface HarEntry {
  request: { method: string; url: string };
  response: { status: number; headers: { name: string; value: string }[]; content: { text?: string; encoding?: string } };
}

// routeFromHAR plays an answer without its CORS header, which FastAPI sends to a CMS page on another origin
async function playRecordingAcrossOrigins(page: Page, file: string): Promise<void> {
  const entries: HarEntry[] = JSON.parse(readFileSync(file, 'utf8')).log.entries;
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const entry = entries.find((e) => e.request.method === request.method() && e.request.url === request.url());
    if (!entry) return route.fallback();
    const { status, headers, content } = entry.response;
    return route.fulfill({
      status,
      headers: { ...Object.fromEntries(headers.map(({ name, value }) => [name, value])), 'access-control-allow-origin': '*' },
      body: Buffer.from(content.text ?? '', content.encoding === 'base64' ? 'base64' : 'utf8'),
    });
  });
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

export const test = base.extend<{
  allowPageErrors: boolean;
  allowServerErrors: boolean;
  playRecordedApi: boolean;
  recordingOf: string | null;
}>({
  allowPageErrors: [false, { option: true }],
  allowServerErrors: [false, { option: true }],
  playRecordedApi: [true, { option: true }],
  recordingOf: [null, { option: true }],
  page: async ({ page, allowPageErrors, allowServerErrors, playRecordedApi, recordingOf }, use, testInfo) => {
    await page.route((url) => !isLocal(url), (route) => route.abort());
    const pageErrors = collectPageErrors(page);
    const unrecorded = RECORD ? [] : await collectUnrecordedRequests(page);
    if (recordingOf && !playRecordedApi) throw new Error('recordingOf needs playRecordedApi');
    if (playRecordedApi && recordingOf) {
      await playRecordingAcrossOrigins(page, desktopRecording(recordingOf));
    } else if (playRecordedApi) {
      await page.routeFromHAR(harFile(testInfo), {
        url: '**/api/**',
        update: RECORD,
        updateContent: 'embed',
        notFound: 'fallback',
      });
    }
    const serverErrors = collectServerErrors(page);
    trackApiRequests(page);
    await use(page);
    // A request still open when the test ends is saved without an answer and would hang on
    // playback, and a request the page has not started yet is missing from the recording.
    if (RECORD) await waitForQuietApi(page);
    if (!allowServerErrors) expect(serverErrors, 'API answers with a server error').toEqual([]);
    expect(unrecorded, 'API requests without a recorded answer').toEqual([]);
    if (!allowPageErrors) expect(pageErrors, 'Uncaught errors in the page').toEqual([]);
  },
});

export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const width = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    window: window.innerWidth,
  }));
  expect(width.page, 'Page wider than the window').toBeLessThanOrEqual(width.window);
}

export async function attachScreenshot(page: Page, testInfo: TestInfo): Promise<void> {
  await waitForApiAnswers(page);
  await expectNoHorizontalScroll(page);
  await testInfo.attach(`${testInfo.project.name} screenshot`, {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
}

export { expect };
