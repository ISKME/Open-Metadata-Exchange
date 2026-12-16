import { expect, type Page } from '@playwright/test';

export async function expectNoPageNotFound(page: Page) {
  await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('alert')).first()).toBeVisible();
  await expect(page.getByText('Page not found')).toHaveCount(0);
}
