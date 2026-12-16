import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { desktopRecording, expect, expectNoHorizontalScroll, test } from './fixtures';

const WIDTHS = [320, 768, 1024];
const EXPLORE_API = '**/api/imls/v2/explore-oer-exchange/';
const RESOURCES_API = '**/api/imls/v2/resources/?*';
const NO_RESOURCES = {
  resources: {
    items: [],
    filters: [
      { name: 'Channel', keyword: 'channel', items: [] },
      { name: 'Subject', keyword: 'subject', items: [] },
    ],
    pagination: { count: 0, numPages: 1, page: 1, perPage: 30, perPageOptions: [30] },
  },
};

async function sharedAnswering(page: Page, channelItems: unknown[]): Promise<void> {
  await page.routeFromHAR(desktopRecording('my-library-opens-on-shared-which-lists-the-resources-of-the-channel-of-this-library'), {
    url: '**/api/**',
  });
  const filters = [
    { name: 'Channel', keyword: 'channel', items: channelItems },
    { name: 'Subject', keyword: 'subject', items: [] },
  ];
  await page.route(RESOURCES_API, (route) =>
    route.fulfill({ json: { resources: { ...NO_RESOURCES.resources, filters } } }),
  );
}

async function searchThenSave(page: Page, answer: { status: number; json: unknown }): Promise<void> {
  await page.routeFromHAR(desktopRecording('search-shows-the-results-for-the-query-of-the-url'), { url: RESOURCES_API });
  await page.route('**/api/channel/*/save', (route) => route.fulfill(answer));
}

async function pressSave(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
}

async function openMenu(page: Page, label: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const filters = page.getByRole('button', { name: /^Filters/ });
  if (await filters.isVisible()) await filters.click();
  await page.getByRole('combobox', { name: label }).filter({ visible: true }).click();
}

interface RebuiltPage {
  name: string;
  path: string;
  prepare?: (page: Page) => Promise<unknown>;
  act?: (page: Page) => Promise<unknown>;
  ready: (page: Page) => Locator;
}

const REBUILT_PAGES: RebuiltPage[] = [
  {
    name: 'Home with resources and channels',
    path: '/',
    prepare: (page) => page.routeFromHAR(desktopRecording('home-shows-the-newest-resources-and-the-channels'), { url: '**/api/**' }),
    ready: (page) => page.getByRole('region', { name: 'Channels' }).getByRole('article').first(),
  },
  { name: 'Home while loading', path: '/', ready: (page) => page.getByText('Loading the newest resources…') },
  {
    name: 'Home when the node fails',
    path: '/',
    prepare: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'The newest resources could not be loaded' }),
  },
  {
    name: 'Search with results',
    path: '/search?q=biology',
    prepare: (page) => page.routeFromHAR(desktopRecording('search-shows-the-results-for-the-query-of-the-url'), { url: RESOURCES_API }),
    ready: (page) => page.getByRole('main').getByRole('article').first(),
  },
  {
    name: 'Search with the sort menu open, on the chosen option',
    path: '/search?q=biology&sort=oldest',
    prepare: (page) => page.routeFromHAR(desktopRecording('search-shows-the-results-for-the-query-of-the-url'), { url: RESOURCES_API }),
    act: (page) => openMenu(page, 'Sort'),
    ready: (page) => page.getByRole('option', { name: 'Oldest first', selected: true }),
  },
  {
    name: 'Search with a filter and more than one page',
    path: '/search?q=biology&channel=ome.openstax&page=2',
    prepare: (page) =>
      page.route(RESOURCES_API, (route) =>
        route.fulfill({
          json: {
            ...NO_RESOURCES,
            resources: {
              ...NO_RESOURCES.resources,
              pagination: { count: 145, numPages: 5, page: 2, perPage: 30, perPageOptions: [30] },
            },
          },
        }),
      ),
    ready: (page) => page.getByRole('navigation', { name: 'Pages of results' }),
  },
  {
    name: 'Search after a save',
    path: '/search?q=biology',
    prepare: (page) => searchThenSave(page, { status: 200, json: { status: 'saved', cms_id: '1', cms_url: 'https://repo.example.org/items/1' } }),
    act: pressSave,
    ready: (page) => page.getByRole('link', { name: /^Saved/ }),
  },
  {
    name: 'Search after a save the node cannot do',
    path: '/search?q=biology',
    prepare: (page) => searchThenSave(page, { status: 422, json: { detail: 'This card cannot be read by this node' } }),
    act: pressSave,
    ready: (page) => page.getByRole('alert').filter({ hasText: 'cannot read this resource' }),
  },
  { name: 'Search while searching', path: '/search?q=biology', ready: (page) => page.getByRole('status').filter({ hasText: 'Searching…' }) },
  {
    name: 'Search without results',
    path: '/search?q=nothing',
    prepare: (page) => page.route(RESOURCES_API, (route) => route.fulfill({ json: NO_RESOURCES })),
    ready: (page) => page.getByText('No resources found'),
  },
  {
    name: 'Search when the node fails',
    path: '/search?q=biology',
    prepare: (page) => page.route(RESOURCES_API, (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'The search could not be done' }),
  },
  {
    name: 'Explore with channels',
    path: '/explore',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('explore-lists-every-channel-of-the-node-with-subscribe-on-all-but-its-own'), { url: EXPLORE_API }),
    ready: (page) => page.getByRole('main').getByRole('listitem').getByRole('link').first(),
  },
  {
    name: 'Explore with the library menu open',
    path: '/explore',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('explore-lists-every-channel-of-the-node-with-subscribe-on-all-but-its-own'), { url: EXPLORE_API }),
    act: (page) => openMenu(page, 'Library'),
    ready: (page) => page.getByRole('option', { name: 'All libraries', selected: true }),
  },
  { name: 'Explore while loading', path: '/explore', ready: (page) => page.getByRole('status') },
  {
    name: 'Explore without channels',
    path: '/explore',
    prepare: (page) => page.route(EXPLORE_API, (route) => route.fulfill({ json: { clientInfo: { name: 'Odisee', slug: 'ome.odisee' }, sections: [{ type: 'Microsites', name: 'By Channels', data: [] }] } })),
    ready: (page) => page.getByText('No channels yet'),
  },
  {
    name: 'Explore when the node fails',
    path: '/explore',
    // A 404, because the app retries a 5xx
    prepare: (page) => page.route(EXPLORE_API, (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'The channels could not be loaded' }),
  },
  {
    name: 'Channel with resources',
    path: '/channels/ome.openstax',
    prepare: (page) => page.routeFromHAR(desktopRecording('channel-lists-the-resources-of-the-channel'), { url: '**/api/**' }),
    ready: (page) => page.getByRole('region', { name: 'Resources' }).getByRole('article').first(),
  },
  { name: 'Channel while loading', path: '/channels/ome.openstax', ready: (page) => page.getByText('Loading the resources…') },
  {
    name: 'Channel that is not on the node',
    path: '/channels/ome.unknown',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('channel-lists-the-resources-of-the-channel'), { url: EXPLORE_API }),
    ready: (page) => page.getByText('This channel is not on this node'),
  },
  {
    name: 'Channel when the node fails',
    path: '/channels/ome.openstax',
    prepare: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'The channel could not be loaded' }),
  },
  {
    name: 'Resource',
    path: '/channels/ome.openstax/resources/biology-2e-1',
    prepare: (page) => page.routeFromHAR(desktopRecording('resource-shows-the-resource'), { url: '**/api/**' }),
    ready: (page) => page.getByRole('region', { name: 'About this resource' }),
  },
  { name: 'Resource while loading', path: '/channels/ome.openstax/resources/biology-2e-1', ready: (page) => page.locator('.MuiSkeleton-root') },
  {
    name: 'Resource that is not on the node',
    path: '/channels/ome.openstax/resources/99',
    prepare: (page) => page.route('**/api/imls/v2/resources/**', (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('heading', { level: 1, name: 'This resource is not on this node' }),
  },
  {
    name: 'Resource when the node fails',
    path: '/channels/ome.openstax/resources/biology-2e-1',
    prepare: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 403, json: {} })),
    ready: (page) => page.getByRole('heading', { level: 1, name: 'The resource could not be loaded' }),
  },
  {
    name: 'My Library, Saved',
    path: '/my-library/saved',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('my-library-saved-without-saved-resources-leads-to-search'), {
        url: '**/api/**',
      }),
    ready: (page) => page.getByText('Nothing saved yet'),
  },
  {
    name: 'My Library, Saved when the node fails',
    path: '/my-library/saved',
    prepare: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'Your saved resources could not be loaded' }),
  },
  {
    name: 'My Library, Subscribed',
    path: '/my-library/subscribed',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('my-library-an-old-sub-page-moves-to-its-section'), { url: '**/api/**' }),
    ready: (page) => page.getByText('No subscriptions yet'),
  },
  {
    name: 'My Library, Subscribed to a channel',
    path: '/my-library/subscribed',
    prepare: async (page) => {
      await page.routeFromHAR(desktopRecording('my-library-an-old-sub-page-moves-to-its-section'), { url: '**/api/**' });
      await page.route('**/api/imls/v2/collections/subscribed**', (route) =>
        route.fulfill({
          json: {
            collections: {
              items: [{ micrositeSlug: 'ome.openstax', name: 'OpenStax', updatedOn: '2026-12-09T21:00:00Z' }],
              pagination: { numPages: 1 },
            },
          },
        }),
      );
    },
    ready: (page) => page.getByRole('button', { name: /press to unsubscribe$/ }),
  },
  {
    name: 'My Library, Subscribed when the node fails',
    path: '/my-library/subscribed',
    prepare: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'Your subscriptions could not be loaded' }),
  },
  {
    name: 'My Library, Shared',
    path: '/my-library/shared',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('my-library-opens-on-shared-which-lists-the-resources-of-the-channel-of-this-library'), {
        url: '**/api/**',
      }),
    ready: (page) => page.getByRole('main').getByRole('article').first(),
  },
  {
    name: 'My Library, Shared when the node fails',
    path: '/my-library/shared',
    prepare: (page) => page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'What your library shares could not be loaded' }),
  },
  {
    name: 'My Library, Shared with nothing yet',
    path: '/my-library/shared',
    prepare: (page) =>
      sharedAnswering(page, [{ slug: 'ome.odisee', name: 'Odisee', numResources: 0 }]),
    ready: (page) => page.getByText('Your library shares nothing yet'),
  },
  {
    name: 'My Library, Shared when the node lacks the channel of the library',
    path: '/my-library/shared',
    prepare: (page) => sharedAnswering(page, []),
    ready: (page) => page.getByRole('alert').filter({ hasText: 'The channel of your library is not on this node' }),
  },
  {
    name: 'My Library, a section it does not have',
    path: '/my-library/settings',
    ready: (page) => page.getByRole('heading', { level: 1, name: 'My Library has no such page' }),
  },
  {
    name: 'Library page',
    path: '/libraries/OpenStax',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('library-page-lists-the-channels-of-the-library'), { url: EXPLORE_API }),
    ready: (page) => page.getByRole('region', { name: 'Channels of this library' }).getByRole('article').first(),
  },
  { name: 'Library page while loading', path: '/libraries/OpenStax', ready: (page) => page.locator('.MuiSkeleton-root') },
  {
    name: 'Library page of an unknown library',
    path: '/libraries/Nobody',
    prepare: (page) =>
      page.routeFromHAR(desktopRecording('library-page-lists-the-channels-of-the-library'), { url: EXPLORE_API }),
    ready: (page) => page.getByRole('heading', { level: 1, name: 'This library is not on this node' }),
  },
  {
    name: 'Library page when the node fails',
    path: '/libraries/OpenStax',
    prepare: (page) => page.route(EXPLORE_API, (route) => route.fulfill({ status: 404, json: {} })),
    ready: (page) => page.getByRole('heading', { level: 1, name: 'The library could not be loaded' }),
  },
  {
    name: 'Page not found',
    path: '/does-not-exist',
    ready: (page) => page.getByRole('heading', { level: 1, name: 'Page not found' }),
  },
  {
    name: 'the accessibility statement',
    path: '/accessibility',
    ready: (page) => page.getByRole('heading', { level: 1, name: 'Accessibility statement' }),
  },
  {
    name: 'the privacy statement',
    path: '/privacy',
    ready: (page) => page.getByRole('heading', { level: 1, name: 'Privacy statement' }),
  },
  {
    name: 'the error screen',
    path: '/explore',
    prepare: (page) => page.route('**/assets/Explore-*.js', (route) => route.abort()),
    ready: (page) => page.getByRole('heading', { level: 1, name: 'This page could not be shown' }),
  },
];
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const summary = violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`);
  expect(summary, 'axe violations').toEqual([]);
}

// axe skips hidden elements, so it misses an aria-hidden element in a list, which the HTML validator rejects
async function expectListsHoldOnlyItems(page: Page): Promise<void> {
  const strayChildren = await page.locator('ul > :not(li, script, template), ol > :not(li, script, template)').count();
  expect(strayChildren, 'elements in a list that are not a list item').toBe(0);
}

test.use({ playRecordedApi: false });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', () => {});
});

for (const width of WIDTHS) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const { name, path, prepare, act, ready } of REBUILT_PAGES) {
      test(name, async ({ page }) => {
        await prepare?.(page);
        await page.goto(path);
        await act?.(page);
        await expect(ready(page)).toBeVisible();
        await expectNoHorizontalScroll(page);
        await expectNoAxeViolations(page);
        await expectListsHoldOnlyItems(page);
      });
    }
  });
}
