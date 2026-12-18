import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { OldRouteRedirect } from './OldRouteRedirect';

function WhereAmI() {
  const { pathname, search, hash } = useLocation();
  return <p>{`${pathname}${search}${hash}`}</p>;
}

describe('OldRouteRedirect', () => {
  test('moves an old link to its new route and keeps the query and the hash', async () => {
    const router = createMemoryRouter(
      [
        { path: 'imls/*', element: <OldRouteRedirect /> },
        { path: 'channels', element: <WhereAmI /> },
      ],
      { initialEntries: ['/imls/browse/?f.search=biology#meta'] },
    );
    render(<RouterProvider router={router} />);
    expect(await screen.findByText('/channels?f.search=biology#meta')).toBeTruthy();
  });

  test.each(['/imls/no-such-old-page', '/imls/collection-details/%E0%A4%A/1/resources'])(
    'shows Page not found for %s, an old link with no new route',
    (path) => {
      const router = createMemoryRouter([{ path: 'imls/*', element: <OldRouteRedirect /> }], {
        initialEntries: [path],
      });
      render(<RouterProvider router={router} />, { wrapper: ThemeWrapper });
      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Go to Home' }).getAttribute('href')).toBe('/');
      expect(router.state.location.pathname).toBe(path);
    },
  );
});
