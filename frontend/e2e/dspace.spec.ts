import { expect, test, type Page, type Request } from '@playwright/test';

// Not with ./fixtures: they block every /api/ call, also those of DSpace
test.skip(!process.env.E2E_DSPACE_URL, 'Needs the DSpace UI: set E2E_DSPACE_URL');
test.use({ baseURL: process.env.E2E_DSPACE_URL });

function ome(page: Page) {
  return page.getByRole('region', { name: 'OME', exact: true });
}

let problems: string[] = [];

function isApiCall(request: Request): boolean {
  return request.url().includes('/api/imls/') && ['fetch', 'xhr'].includes(request.resourceType());
}

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('requestfailed', (request) => {
    if (isApiCall(request)) problems.push(`failed ${request.url()}`);
  });
  page.on('response', (response) => {
    if (isApiCall(response.request()) && response.status() >= 400) {
      problems.push(`${response.status()} ${response.url()}`);
    }
  });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('OME shows inside a DSpace page and its links stay under /ome', async ({ page }) => {
  await page.goto('/ome');
  await expect(ome(page)).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveTitle('Home · OME');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Explore' }).click();
  await expect(page).toHaveURL(/\/ome\/explore$/);
  await expect(ome(page).getByRole('heading', { level: 1, name: 'Explore channels' })).toBeVisible();
});

test('the OME link in the menu of DSpace opens OME', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('menuitem', { name: 'OME', exact: true }).click();
  await expect(page).toHaveURL(/\/ome$/);
  await expect(ome(page)).toBeVisible({ timeout: 30_000 });
});

test('a deep link opens its page in DSpace', async ({ page }) => {
  await page.goto('/ome/explore');
  await expect(ome(page).getByRole('heading', { level: 1, name: 'Explore channels' })).toBeVisible({ timeout: 30_000 });
  await expect(ome(page).getByRole('listitem').first().getByRole('link')).toBeVisible();
});

test('OME stops on another DSpace page and starts again on the way back', async ({ page }) => {
  await page.goto('/ome');
  await expect(ome(page)).toBeVisible({ timeout: 30_000 });
  await page.locator('a[href="/community-list"]').first().click();
  await expect(page).toHaveURL(/\/community-list$/);
  await expect(ome(page)).toHaveCount(0);
  await page.goBack();
  await expect(ome(page)).toBeVisible();
});
