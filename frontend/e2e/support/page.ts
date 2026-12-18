import { expect, type Locator, type Page } from '@playwright/test';

export function ome(page: Page): Locator {
  return page.getByRole('region', { name: 'OME', exact: true });
}

export async function mainNavigation(page: Page): Promise<Locator> {
  const navigation = page.getByRole('navigation', { name: 'Main' });
  await expect(navigation).toBeAttached();
  const menuButton = page.getByRole('button', { name: 'Menu' });
  if (await menuButton.isVisible()) await menuButton.click();
  return navigation;
}

export async function chooseOption(select: Locator, option: string): Promise<void> {
  await select.click();
  await select.page().getByRole('option', { name: option, exact: true }).click();
}

export async function expectNoPageNotFound(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('alert')).first()).toBeVisible();
  await expect(page.getByText('Page not found')).toHaveCount(0);
}
