import { render } from '@testing-library/react';
import { useEffect } from 'react';
import { createMemoryRouter, parsePath, RouterProvider, useRouteError, type RouteObject } from 'react-router';
import { expect, onTestFinished } from 'vitest';
import { AppWrapper } from './AppWrapper';

export type TestRouter = ReturnType<typeof createMemoryRouter>;

function RecordRouteError({ onError }: { onError: (error: unknown) => void }) {
  const error = useRouteError();
  useEffect(() => onError(error), [error, onError]);
  return <p>A route threw while rendering</p>;
}

// The router shows its own error page for an error thrown while rendering, so without this a
// test that looks for missing text fails for the wrong reason, or passes
export function renderRoutesRecordingErrors(routes: RouteObject[], url = '/', state?: unknown) {
  const routeErrors: unknown[] = [];
  const onError = (error: unknown) => {
    routeErrors.push(error);
  };
  const router = createMemoryRouter([{ errorElement: <RecordRouteError onError={onError} />, children: routes }], {
    initialEntries: [{ ...parsePath(url), state }],
  });
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return { router, routeErrors };
}

export function renderRoutes(routes: RouteObject[], url = '/', state?: unknown): TestRouter {
  const { router, routeErrors } = renderRoutesRecordingErrors(routes, url, state);
  onTestFinished(() => expect(routeErrors, 'A route threw while rendering').toEqual([]));
  return router;
}

export function urlOf(router: TestRouter): string {
  const { pathname, search } = router.state.location;
  return pathname + search;
}
