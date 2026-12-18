import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { createAppRoutes } from './router';

vi.mock('@/pages/NotFound', () => ({
  NotFoundPage: () => {
    throw new Error('render failed');
  },
}));

describe('RouteError on the routes of the app', () => {
  test('a page that throws shows an error with a retry and a way home inside the layout, and logs it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const router = createMemoryRouter(createAppRoutes({ embedded: true }), { initialEntries: ['/does-not-exist'] });
    render(<RouterProvider router={router} />, { wrapper: ThemeWrapper });

    expect(await screen.findByRole('heading', { level: 1, name: 'This page could not be shown' })).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to Home' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(document.title).toBe('Error · OME');
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: 'render failed' }));
  });
});
