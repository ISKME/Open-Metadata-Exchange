import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const OME_PAGE = '/library/ome';
const LOADER_BUDGET_BYTES = 10_000;
const FAILURE_TEXT = 'OME could not load. Reload the page.';

function ome(page: Page) {
  return page.getByRole('region', { name: 'OME', exact: true });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { cspViolations: violations });
    document.addEventListener('securitypolicyviolation', (event) => violations.push(`${event.violatedDirective} ${event.blockedURI}`));
  });
});

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)).toEqual([]);
});

test.describe(() => {
  test.use({ recordingOf: 'home-shows-the-newest-resources-and-the-channels' });

  test('Home shows its cards between the header and footer of the CMS', async ({ page }) => {
    await page.goto(OME_PAGE);
    await expect(ome(page).getByRole('region', { name: 'New resources' }).getByRole('article')).toHaveCount(3);
    await expect(page.locator('#cms-heading')).toBeVisible();
    await expect(page.getByText(/^OME node at/)).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Explore' })).toHaveAttribute(
      'href',
      `${OME_PAGE}/explore`,
    );
  });

  test('the CMS keeps its own styles', async ({ page }) => {
    await page.goto(OME_PAGE);
    await expect(ome(page).getByRole('heading', { level: 1, name: 'New in OME' })).toBeVisible();
    const cms = await page.evaluate(() => ({
      headingFont: getComputedStyle(document.getElementById('cms-heading')!).fontFamily,
      textMargin: getComputedStyle(document.getElementById('cms-text')!).marginTop,
      textColorVariable: getComputedStyle(document.documentElement).getPropertyValue('--text-color'),
    }));
    expect(cms).toEqual({ headingFont: 'Georgia, serif', textMargin: '16px', textColorVariable: '' });
  });

  test('stops when its container leaves the page and starts in a new one', async ({ page }) => {
    await page.goto(OME_PAGE);
    await expect(ome(page)).toBeVisible();
    await expect(page).not.toHaveTitle('Example Library');
    await expect(ome(page).getByRole('region', { name: 'New resources' }).getByRole('article')).toHaveCount(3);
    const omeStyles = page.locator('style[data-emotion^="ome"]');
    const stylesBefore = await omeStyles.count();
    await page.evaluate(() => document.getElementById('ome')?.remove());
    await expect(ome(page)).toHaveCount(0);
    await expect(page).toHaveTitle('Example Library');
    await page.evaluate(() => {
      const container = document.createElement('div');
      Object.assign(container.dataset, { ome: '', basePath: '/library/ome', nonce: 'e2e' });
      document.body.append(container);
    });
    await expect(ome(page).getByRole('region', { name: 'New resources' }).getByRole('article')).toHaveCount(3);
    expect(await omeStyles.count()).toBe(stylesBefore);
  });
});

test.describe(() => {
  test.use({ recordingOf: 'explore-lists-every-channel-of-the-node-with-subscribe-on-all-but-its-own' });

  test('a logo the API gives as a path comes from the node', async ({ page }) => {
    const logo = page.waitForRequest('http://localhost:4100/api/imls/demo/odisee.svg');
    await page.goto(`${OME_PAGE}/explore`);
    await logo;
  });
});

test.describe(() => {
  test.use({ recordingOf: 'channel-lists-the-resources-of-the-channel' });

  test('a deep link opens its page', async ({ page }) => {
    await page.goto(`${OME_PAGE}/channels/ome.openstax`);
    await expect(ome(page).getByRole('link', { name: 'Biology 2e', exact: true })).toBeVisible();
  });
});

test.describe(() => {
  test.use({ recordingOf: 'channel-save-sends-the-card-to-the-save-route-and-shows-it-is-saved' });

  test('Save reaches the node', async ({ page }) => {
    let savedBody: unknown;
    await page.route('**/api/channel/ome.openstax/save', async (route) => {
      savedBody = route.request().postDataJSON();
      await route.fulfill({
        json: { status: 'saved', cms_id: '1', cms_url: 'https://repo.example.org/items/1' },
        headers: { 'access-control-allow-origin': '*' },
      });
    });
    await page.goto(`${OME_PAGE}/channels/ome.openstax`);
    await ome(page).getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
    await expect(ome(page).getByRole('link', { name: /^Saved/ })).toHaveAttribute('href', 'https://repo.example.org/items/1');
    expect(savedBody).toEqual({ id: 1 });
  });
});

test.describe(() => {
  test.use({ playRecordedApi: false });

  test('a container without its page path says OME could not load and logs why', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.route('**/api/**', () => {});
    await page.goto(OME_PAGE);
    await expect(ome(page)).toBeVisible();
    await page.evaluate(() => {
      const container = document.createElement('div');
      container.dataset.ome = '';
      container.id = 'broken';
      document.body.append(container);
    });
    await expect(page.locator('#broken')).toHaveText(FAILURE_TEXT);
    expect(errors.join('\n')).toContain('the container needs data-base-path, the path of its page');
  });

  test('a page without a container of OME loads only the small loader of OME', async ({ page }) => {
    const scripts: Promise<{ path: string; bytes: number }>[] = [];
    page.on('response', (response) => {
      if (response.request().resourceType() !== 'script') return;
      const path = new URL(response.url()).pathname;
      scripts.push(response.body().then((body) => ({ path, bytes: body.length })));
    });
    await page.addInitScript(() => {
      const takeOmeOut = () => document.getElementById('ome')?.removeAttribute('data-ome');
      new MutationObserver(takeOmeOut).observe(document, { childList: true, subtree: true });
    });
    await page.goto(OME_PAGE, { waitUntil: 'networkidle' });
    await expect(page.locator('#ome')).toContainText('Loading OME');
    const loaded = await Promise.all(scripts);
    expect(loaded.map(({ path }) => path)).toContain('/static/ome.js');
    expect(loaded.filter(({ path }) => !/^\/static\/(ome|assets\/preload-helper-[\w-]+)\.js$/.test(path))).toEqual([]);
    expect(loaded.reduce((total, { bytes }) => total + bytes, 0)).toBeLessThan(LOADER_BUDGET_BYTES);
  });

  test('a part of OME that does not load is shown in the page', async ({ page }) => {
    await page.route('**/static/assets/app-*.js', (route) => route.abort());
    await page.goto(OME_PAGE);
    await expect(page.locator('#ome')).toHaveText(FAILURE_TEXT);
  });
});
