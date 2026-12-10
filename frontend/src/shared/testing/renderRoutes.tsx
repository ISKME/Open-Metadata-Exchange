import { render } from '@testing-library/react';
import { createMemoryRouter, parsePath, RouterProvider, type RouteObject } from 'react-router';
import { AppWrapper } from './AppWrapper';

export type TestRouter = ReturnType<typeof createMemoryRouter>;

export function renderRoutes(routes: RouteObject[], url = '/', state?: unknown): TestRouter {
  const router = createMemoryRouter(routes, { initialEntries: [{ ...parsePath(url), state }] });
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

export function urlOf(router: TestRouter): string {
  const { pathname, search } = router.state.location;
  return pathname + search;
}
