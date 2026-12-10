import type { Page } from '@playwright/test';
import { attachScreenshot, expect, test } from './fixtures';
import { expectNoPageNotFound } from './expectations';
import { chooseOption, mainNavigation } from './actions';

// Ids from the cards of seed_cards.py.
const OPENSTAX_CHANNEL = '/channels/ome.openstax';
const BIOLOGY_RESOURCE = '/channels/ome.openstax/resources/biology-2e-1';

// FastAPI's own example of a successful save (SaveResponse in server/schemas.py).
const SAVED = {
  status: 'saved',
  cms_id: '6bb452d9-d7e5-4f34-a534-630dbb6d4d31',
  cms_url: 'https://repo.example.org/items/6bb452d9-d7e5-4f34-a534-630dbb6d4d31',
};

async function saveAnswering(
  page: Page,
  channel: string,
  answer: { status: number; json: unknown } = { status: 200, json: SAVED },
): Promise<() => unknown> {
  let body: unknown;
  await page.route(`**/api/channel/${channel}/save`, async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill(answer);
  });
  return () => body;
}

test.describe('Navigation', () => {
  test('the menu leads to Home, Explore and My Library', async ({ page }) => {
    await page.goto('/');
    const menu = await mainNavigation(page);
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    await expect(menu.getByRole('link', { name: 'Explore' })).toHaveAttribute('href', '/explore');
    await expect(menu.getByRole('link', { name: 'My Library' })).toHaveAttribute('href', '/my-library/shared');
    const scrolled = await menu.evaluate((nav) => {
      nav.scrollTo(10, 10);
      return { left: nav.scrollLeft, top: nav.scrollTop };
    });
    expect(scrolled).toEqual({ left: 0, top: 0 });
  });
});

async function expectHomeLoaded(page: Page): Promise<void> {
  await expect(page.getByRole('region', { name: 'New resources' }).getByRole('article')).toHaveCount(3);
  await expect(page.getByRole('region', { name: 'Channels' }).getByRole('article')).toHaveCount(3);
}

test.describe('Home', () => {
  test('a click anywhere on a row opens it, and the channel in the row keeps its own link', async ({ page }) => {
    await page.goto('/');
    const firstResource = page.getByRole('region', { name: 'New resources' }).getByRole('article').first();
    const title = await firstResource.getByRole('heading', { level: 3 }).textContent();
    // The row link covers the subjects by design, so Playwright refuses to click them and the mouse clicks their place
    const subjects = await firstResource.getByRole('list', { name: 'Subjects' }).boundingBox();
    if (!subjects) throw new Error('Expected the subjects of the row');
    await page.mouse.click(subjects.x + subjects.width / 2, subjects.y + subjects.height / 2);
    await expect(page.getByRole('heading', { level: 1, name: title ?? '' })).toBeVisible();
    await page.goBack();
    await page.getByRole('region', { name: 'New resources' }).getByRole('article').first().getByRole('link').nth(1).click();
    await expect(page).toHaveURL(/\/channels\/[^/]+$/);
  });

  test('shows the newest resources and the channels', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'New in OME' })).toBeVisible();
    await expectHomeLoaded(page);
    const newResources = page.getByRole('region', { name: 'New resources' });
    await expect(newResources.getByRole('heading', { level: 3, name: 'Accessible web design: a checklist' })).toBeVisible();
    const subscriptions = page.getByRole('region', { name: 'From your subscriptions' });
    await expect(subscriptions.getByText('No subscriptions yet')).toBeVisible();
    await expect(subscriptions.getByRole('link', { name: 'Explore channels' })).toHaveAttribute('href', '/explore');
    await attachScreenshot(page, testInfo);
  });

  test('a resource opens its resource page', async ({ page }) => {
    await page.goto('/');
    await expectHomeLoaded(page);
    await page.getByRole('link', { name: 'Accessible web design: a checklist' }).click();
    await expect(page).toHaveURL('/channels/ome.odisee/resources/accessible-web-design-a-checklist-2');
  });

  test('the search opens Search with the query', async ({ page }) => {
    await page.goto('/');
    await expectHomeLoaded(page);
    await page.getByRole('searchbox', { name: 'Search resources on OME' }).fill('biology');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL('/search?q=biology');
    await expect(page.getByRole('heading', { level: 1, name: 'Search' })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('1 resource for “biology”');
  });

  test('the links lead to the pages of each task', async ({ page }) => {
    await page.goto('/');
    const links = {
      'Search all resources': '/search',
      'All subscriptions': '/my-library/subscribed',
      'All channels': '/explore',
    };
    const tasks = {
      'Search for resources': '/search',
      'Discover channels': '/explore',
      'Manage what you share': '/my-library/shared',
      'Stay updated': '/my-library/subscribed',
    };
    const getStarted = page.getByRole('region', { name: 'Get started with OME' });
    await Promise.all([
      ...Object.entries(links).map(
        ([name, href]) => expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href),
      ),
      ...Object.entries(tasks).map(
        ([name, href]) => expect(getStarted.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute('href', href),
      ),
    ]);
  });
});

test.describe('Explore', () => {
  test('lists every channel of the node, with Subscribe on all but its own', async ({ page }, testInfo) => {
    await page.goto('/explore');
    await expect(page.getByRole('heading', { level: 1, name: 'Explore channels' })).toBeVisible();
    await expect(page.getByText('4 channels')).toBeVisible();
    const channels = page.getByRole('main').getByRole('article');
    await expect(channels).toHaveCount(4);
    await expect(channels.getByRole('heading').getByRole('link')).toHaveCount(4);
    await expect(channels.getByRole('button', { name: /^Subscribe to / })).toHaveCount(3);
    await expect(channels.getByRole('button', { name: 'Subscribe to Metadata from a DSpace repository' })).toHaveCount(0);
    await expect(page.getByText('· No resources yet')).toBeVisible();
    await expect(channels.getByRole('link', { name: 'OAPEN Library', exact: true })).toHaveAttribute(
      'href',
      '/libraries/OAPEN%20Library',
    );
    await expect(page.getByRole('link', { name: 'Metadata from OpenStax open textbooks' })).toHaveAttribute(
      'href',
      OPENSTAX_CHANNEL,
    );
    const odisee = channels.filter({ hasText: 'Metadata from a DSpace repository' });
    await expect(odisee.getByText('OD', { exact: true })).toBeVisible();
    await attachScreenshot(page, testInfo);
  });

  test('the filters narrow the channels down and keep their choice in the URL', async ({ page }, testInfo) => {
    await page.goto('/explore');
    await expect(page.getByText('4 channels')).toBeVisible();
    await page.getByRole('searchbox', { name: 'Filter channels' }).fill('openstax');
    await expect(page.getByText('1 channel', { exact: true })).toBeVisible();
    await expect(page).toHaveURL('/explore?filter=openstax');
    await page.getByRole('searchbox', { name: 'Filter channels' }).fill('');
    await expect(page).toHaveURL('/explore');
    await expect(page.getByText('4 channels')).toBeVisible();
    const subject = page.getByRole('combobox', { name: 'Subject' });
    if (testInfo.project.name === 'phone') {
      await expect(subject).toBeHidden();
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
    }
    await chooseOption(subject, 'Biology');
    await expect(page).toHaveURL('/explore?subject=biology');
    await expect(page.getByRole('main').getByRole('article')).toHaveCount(1);
  });
});

test.describe('Old Browse URLs', () => {
  test('/channels opens Explore', async ({ page }) => {
    await page.goto('/channels');
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Explore channels' })).toBeVisible();
  });

  test('/channels with a query opens Search', async ({ page }) => {
    await page.goto('/channels?f.search=biology');
    await expect(page).toHaveURL('/search?q=biology');
  });
});

test.describe('Channel', () => {
  test('lists the resources of the channel', async ({ page }, testInfo) => {
    await page.goto(OPENSTAX_CHANNEL);
    await expect(page.getByRole('heading', { level: 1, name: 'Metadata from OpenStax open textbooks' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Subscribe to Metadata from OpenStax open textbooks' })).toBeVisible();
    const resources = page.getByRole('region', { name: 'Resources' });
    await expect(resources.getByRole('link', { name: 'Biology 2e', exact: true })).toBeVisible();
    await expect(resources.getByRole('link', { name: 'Introductory Statistics 2e', exact: true })).toBeVisible();
    await attachScreenshot(page, testInfo);
  });

  test('a resource opens its resource page', async ({ page }) => {
    await page.goto(OPENSTAX_CHANNEL);
    await page.getByRole('link', { name: 'Biology 2e', exact: true }).click();
    await expect(page).toHaveURL(BIOLOGY_RESOURCE);
  });

  test('Save sends the card to the save route and shows it is saved', async ({ page }) => {
    const savedBody = await saveAnswering(page, 'ome.openstax');
    await page.goto(OPENSTAX_CHANNEL);
    await page.getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
    await expect(page.getByRole('link', { name: /^Saved/ })).toHaveAttribute('href', SAVED.cms_url);
    expect(savedBody()).toEqual({ id: 1 });
  });

  test('the filter searches inside the channel', async ({ page }) => {
    await page.goto(OPENSTAX_CHANNEL);
    const search = page.waitForRequest((request) => /channel=ome\.openstax.*biology|biology.*channel=ome\.openstax/.test(request.url()));
    await page.getByRole('searchbox', { name: 'Filter this channel' }).fill('biology');
    await search;
    await expect(page).toHaveURL(`${OPENSTAX_CHANNEL}?q=biology`);
  });

  test('the breadcrumb leads back to Explore', async ({ page }) => {
    await page.goto(OPENSTAX_CHANNEL);
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Explore' }).click();
    await expect(page).toHaveURL(/\/explore$/);
  });
});

test.describe('Resource', () => {
  test('an old link with the number alone moves to the link with the title', async ({ page }) => {
    await page.goto('/channels/ome.openstax/resources/1');
    await expect(page.getByRole('heading', { level: 1, name: 'Biology 2e' })).toBeVisible();
    await expect(page).toHaveURL(BIOLOGY_RESOURCE);
  });

  test('shows the resource', async ({ page }, testInfo) => {
    await page.goto(BIOLOGY_RESOURCE);
    await expect(page.getByRole('heading', { level: 1, name: 'Biology 2e' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View resource (new tab)' })).toHaveAttribute(
      'href',
      'https://openstax.org/details/books/biology-2e',
    );
    const about = page.getByRole('region', { name: 'About this resource' });
    await expect(about.getByRole('link', { name: 'CC BY 4.0 (new tab)' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by/4.0/',
    );
    await attachScreenshot(page, testInfo);
  });

  test('Save sends the card to the save route and shows it is saved', async ({ page }) => {
    const savedBody = await saveAnswering(page, 'ome.openstax');
    await page.goto(BIOLOGY_RESOURCE);
    await page.getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
    const saved = page.getByRole('link', { name: /^Saved/ });
    await expect(saved).toHaveAttribute('href', SAVED.cms_url);
    await expect(saved).toBeFocused();
    expect(savedBody()).toEqual({ id: 1 });
  });

  test('the breadcrumb leads back to the channel', async ({ page }) => {
    await page.goto(BIOLOGY_RESOURCE);
    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'Metadata from OpenStax open textbooks' })
      .click();
    await expect(page).toHaveURL(OPENSTAX_CHANNEL);
  });
});

test.describe('Search', () => {
  test('a result opens its resource under Home, and the breadcrumb leads back to the results', async ({ page }) => {
    await page.goto('/search?q=biology');
    await page.getByRole('link', { name: 'Biology 2e', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Biology 2e' })).toBeVisible();
    const tabs = await mainNavigation(page);
    await expect(tabs.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'true');
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Search results' }).click();
    await expect(page).toHaveURL('/search?q=biology');
    await expect(page.getByRole('link', { name: 'Biology 2e', exact: true })).toBeVisible();
  });

  test.describe(() => {
    test.use({ allowServerErrors: true });

    test('a library that does not answer says so and offers Try again', async ({ page }) => {
      await saveAnswering(page, 'ome.openstax', { status: 502, json: { detail: 'The CMS is unreachable' } });
      await page.goto('/search?q=biology');
      await page.getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
      await expect(page.getByRole('alert')).toHaveText('Your library did not answer. Try again later.');
      await expect(page.getByRole('button', { name: 'Try again: Biology 2e' })).toBeFocused();
    });
  });

  test('shows the results for the query of the URL', async ({ page }, testInfo) => {
    await page.goto('/search?q=biology');
    await expect(page.getByRole('heading', { level: 1, name: 'Search' })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('1 resource for “biology”');
    await expect(page.getByRole('link', { name: 'Biology 2e', exact: true })).toHaveAttribute('href', BIOLOGY_RESOURCE);
    await attachScreenshot(page, testInfo);
  });

  test('Save sends the card to the node and moves focus to the link to the saved item', async ({ page }) => {
    const savedBody = await saveAnswering(page, 'ome.openstax');
    await page.goto('/search?q=biology');
    await page.getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
    const saved = page.getByRole('link', { name: /^Saved/ });
    await expect(saved).toHaveAttribute('href', SAVED.cms_url);
    await expect(saved).toBeFocused();
    expect(savedBody()).toEqual({ id: 1 });
  });

  test('a resource the library has already counts as saved', async ({ page }) => {
    await saveAnswering(page, 'ome.openstax', { status: 409, json: { detail: SAVED } });
    await page.goto('/search?q=biology');
    await page.getByRole('button', { name: 'Save to My Library: Biology 2e' }).click();
    await expect(page.getByRole('link', { name: /^Saved/ })).toHaveAttribute('href', SAVED.cms_url);
  });


  test('a channel narrows the results and Clear filters shows them all again', async ({ page }, testInfo) => {
    await page.goto('/search');
    await expect(page.getByRole('status')).toHaveText('6 resources');
    const openstax = page.getByRole('checkbox', { name: 'Metadata from OpenStax open textbooks 2' });
    const filters = page.getByRole('button', { name: 'Filters', exact: true });
    if (testInfo.project.name === 'phone') {
      await expect(openstax).toBeHidden();
      await filters.click();
    } else {
      await expect(filters).toBeHidden();
    }
    // Not check(): it looks at the box right after the click, before the navigation that ticks it
    await openstax.click();
    await expect(openstax).toBeChecked();
    await expect(page).toHaveURL('/search?channel=ome.openstax');
    await expect(page.getByRole('status')).toHaveText('2 resources');
    await expect(page.getByRole('button', { name: 'Remove filter Metadata from OpenStax open textbooks' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL('/search');
    await expect(page.getByRole('status')).toHaveText('6 resources');
  });

  test('a subject narrows the results and the sort orders them', async ({ page }, testInfo) => {
    await page.goto('/search');
    await expect(page.getByRole('status')).toHaveText('6 resources');
    if (testInfo.project.name === 'phone') await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const mathematics = page.getByRole('checkbox', { name: 'Mathematics 2' });
    await mathematics.click();
    await expect(page).toHaveURL('/search?subject=mathematics');
    await expect(page.getByRole('status')).toHaveText('2 resources');
    await chooseOption(page.getByRole('combobox', { name: 'Sort' }).filter({ visible: true }), 'Title A to Z');
    await expect(page).toHaveURL('/search?subject=mathematics&sort=title');
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Introductory Statistics 2e',
      'Linear Algebra',
    ]);
  });

  test('an old f.search link searches for its query', async ({ page }) => {
    await page.goto('/search?f.search=biology');
    await expect(page.getByRole('status')).toHaveText('1 resource for “biology”');
  });
});

test.describe('My Library', () => {
  test('opens on Shared, which lists the resources of the channel of this library', async ({ page }, testInfo) => {
    await page.goto('/my-library');
    await expect(page).toHaveURL('/my-library/shared');
    await expect(
      page.getByRole('navigation', { name: 'My Library' }).getByRole('link', { name: /^Shared by/ }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('main').getByRole('article').first()).toBeVisible();
    await attachScreenshot(page, testInfo);
  });

  test('Shared and the library page of this node lead to each other', async ({ page }) => {
    await page.goto('/my-library/shared');
    await page.getByRole('link', { name: /^See the library page of / }).click();
    await expect(page).toHaveURL(/\/libraries\//);
    await expect(page.getByText('This is the library of this node.')).toBeVisible();
    await page.getByRole('link', { name: 'See what it shares in My Library' }).click();
    await expect(page).toHaveURL('/my-library/shared');
    await expect(page.getByRole('main').getByRole('article').first()).toBeVisible();
  });

  test('Saved without saved resources leads to Search', async ({ page }, testInfo) => {
    await page.goto('/my-library/saved');
    await expect(page.getByRole('heading', { level: 1, name: 'My Library' })).toBeVisible();
    const sections = page.getByRole('navigation', { name: 'My Library' });
    await expect(sections.getByRole('link', { name: 'Saved' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Nothing saved yet')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Search for resources' })).toHaveAttribute(
      'href',
      '/search',
    );
    await attachScreenshot(page, testInfo);
  });

  test('an old sub-page moves to its section', async ({ page }) => {
    await page.goto('/my-library/subscribed-updates');
    await expect(page).toHaveURL('/my-library/subscribed');
    await expect(page.getByText('No subscriptions yet')).toBeVisible();
  });
});

test.describe('Library page', () => {
  test('lists the channels of the library', async ({ page }, testInfo) => {
    await page.goto('/libraries/OpenStax');
    await expect(page.getByRole('heading', { level: 1, name: 'OpenStax' })).toBeVisible();
    const channels = page.getByRole('region', { name: 'Channels of this library' });
    await expect(channels.getByRole('link', { name: 'Metadata from OpenStax open textbooks' })).toHaveAttribute(
      'href',
      OPENSTAX_CHANNEL,
    );
    await attachScreenshot(page, testInfo);
  });

  test('an old link with a channel opens the page of its library', async ({ page }) => {
    await page.goto('/libraries/ome.openstax');
    await expect(page).toHaveURL('/libraries/OpenStax');
  });

  test('the channel page leads to its library', async ({ page }) => {
    await page.goto(OPENSTAX_CHANNEL);
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'OpenStax' }).click();
    await expect(page).toHaveURL('/libraries/OpenStax');
  });
});

test.describe('Old links', () => {
  // Only the new URL is pinned: the API answers every call with an empty object.
  test.use({ allowPageErrors: true, playRecordedApi: false });

  const moves = {
    '/imls': '/',
    '/imls/explore-oer-exchange': '/explore',
    '/imls/browse': '/explore',
    '/imls/browse/?f.search=biology': '/search?q=biology',
    '/imls/collection-details/ome.openstax/1/resources': OPENSTAX_CHANNEL,
    '/imls/search?f.search=biology': '/search?f.search=biology',
    '/imls/asset/ome.openstax/materials/1': '/channels/ome.openstax/resources/1',
    '/imls/microsite/ome.odisee': '/libraries/ome.odisee',
    '/imls/site-collections/shared-collections': '/my-library/shared',
  };

  Object.entries(moves).forEach(([oldPath, newPath]) => {
    test(`${oldPath} moves to ${newPath}`, async ({ page }) => {
      await page.route('**/api/**', (route) => route.fulfill({ json: {} }));
      await page.goto(oldPath);
      await expect(page).toHaveURL(newPath);
      await expectNoPageNotFound(page);
    });
  });

  test('a path that never existed shows Page not found, with a way to Home and Explore', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page).toHaveTitle('Page not found · OME');
    await expect(page.getByRole('main').getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/');
    await expect(page.getByRole('main').getByRole('link', { name: 'Explore channels' })).toHaveAttribute(
      'href',
      '/explore',
    );
  });
});

test.describe('Error screen', () => {
  test.use({ allowPageErrors: true, playRecordedApi: false });

  test('when a page cannot be loaded, it offers a retry and a way home', async ({ page }) => {
    await page.route('**/assets/Explore-*.js', (route) => route.abort());
    await page.goto('/explore');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('could not be shown');
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(alert.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/');
  });
});

test.describe('Layout', () => {
  test.use({ allowPageErrors: true, playRecordedApi: false });

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/**', (route) => route.fulfill({ json: {} }));
  });

  test('the skip link is the first stop and leads to the content', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('after a link, the title names the page and focus is on its heading', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Home · OME');
    await expect(page.getByRole('heading', { level: 1, name: 'New in OME' })).toBeVisible();
    await (await mainNavigation(page)).getByRole('link', { name: 'Explore' }).click();
    await expect(page).toHaveTitle('Explore · OME');
    await expect(page.getByRole('heading', { level: 1, name: 'Explore channels' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Explore' })).toHaveAttribute('aria-current', 'page');
    await (await mainNavigation(page)).getByRole('link', { name: 'My Library' }).click();
    await expect(page).toHaveTitle('My Library · OME');
    await expect(page.getByRole('heading', { level: 1, name: 'My Library' })).toBeFocused();
  });
});
