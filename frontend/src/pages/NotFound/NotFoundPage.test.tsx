import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { NotFoundPage } from './NotFoundPage';

test('says the page is not found and leads to Home and Explore', () => {
  render(
    <MemoryRouter>
      <NotFoundPage />
    </MemoryRouter>,
    { wrapper: ThemeWrapper },
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Go to Home' }).getAttribute('href')).toBe('/');
  expect(screen.getByRole('link', { name: 'Explore channels' }).getAttribute('href')).toBe('/explore');
});
