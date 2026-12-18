import { readdirSync } from 'node:fs';
import path from 'node:path';
import { answerApi } from './support/api';
import { expect, test } from './support/fixtures';
import { expectNoPageNotFound } from './support/page';

// Only the routes are pinned: the API answers every call with an empty object.
test.use({ allowPageErrors: true, playRecordedApi: false });

test.beforeEach(async ({ page }) => {
  await answerApi(page, { json: {} });
});

test('a deep link loads the pages and their styles', async ({ page }) => {
  const failedFiles: string[] = [];
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().includes('/api/')) failedFiles.push(response.url());
  });
  await page.goto('/imls/does-not-exist');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  expect(failedFiles).toEqual([]);
});

test('the menu stays under /imls', async ({ page }) => {
  await page.goto('/imls');
  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect(menu.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/imls');
  await expect(menu.getByRole('link', { name: 'Explore' })).toHaveAttribute('href', '/imls/explore');
  await expect(menu.getByRole('link', { name: 'My Library' })).toHaveAttribute('href', '/imls/my-library/shared');
});

test('the links of Get started with OME stay under /imls', async ({ page }) => {
  await page.goto('/imls');
  await page.getByRole('link', { name: /^Discover channels/ }).click();
  await expect(page).toHaveURL('/imls/explore');
});

test('an old link moves to its new route under /imls', async ({ page }) => {
  await page.goto('/imls/explore-oer-exchange');
  await expect(page).toHaveURL('/imls/explore');
  await expectNoPageNotFound(page);
});

test('when a page cannot be loaded, the error screen links to Home under /imls', async ({ page }) => {
  await page.route('**/imls/assets/Explore-*.js', (route) => route.abort());
  await page.goto('/imls/explore');
  await expect(page.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/imls');
});

// nginx caches /imls/assets/ for a year as immutable, which is only safe for a name that changes with its content
test('every file the node caches for a year has a hash in its name', () => {
  const assets = readdirSync(path.join(import.meta.dirname, '..', 'build', 'assets'));
  expect(assets.length).toBeGreaterThan(0);
  expect(assets.filter((file) => !/-[\w-]{8,}\.js(\.map)?$/.test(file))).toEqual([]);
});

test('the footer leads to the statements under the path of the node, and the app is not indexed', async ({ page }) => {
  await page.goto('/imls/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(/\/imls\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy statement' })).toBeVisible();
});
