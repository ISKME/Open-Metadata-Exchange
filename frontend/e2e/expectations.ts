import { expect, type Page } from '@playwright/test';

export async function expectNoPageNotFound(page: Page) {
  await expect(page.locator('.ome-legacy').or(page.getByRole('alert')).first()).toBeVisible();
  await expect(page.getByText('Page not found')).toHaveCount(0);
}
