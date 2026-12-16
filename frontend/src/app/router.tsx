import { createBrowserRouter, type RouteObject } from 'react-router';
import { HomePage } from '@/pages/Home';
import { NotFoundPage } from '@/pages/NotFound';
import { SearchPage } from '@/pages/Search';
import { oldRoutePaths, routes } from '@/shared/config/routes';
import { BrowseRedirect } from './BrowseRedirect';
import { AppLayout, type LayoutOptions } from './layout/AppLayout';
import { OldRouteRedirect } from './OldRouteRedirect';
import { RouteError } from './RouteError';

const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: routes.devComponents,
        lazy: async () => ({ Component: (await import('@/pages/ComponentGallery')).ComponentGallery }),
      },
    ]
  : [];

// The error screen keeps the layout, so the tabs stay usable
export const pageRoutes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      ...oldRoutePaths.map((path) => ({ path, element: <OldRouteRedirect /> })),
      ...devRoutes,
      // In the main bundle, so the first page and the results of a search wait for one download less.
      { path: routes.home, Component: HomePage },
      { path: routes.search, Component: SearchPage },
      {
        path: routes.explore,
        lazy: async () => ({ Component: (await import('@/pages/Explore')).ExplorePage }),
      },
      { path: routes.channels, element: <BrowseRedirect /> },
      {
        path: routes.channel,
        lazy: async () => ({ Component: (await import('@/pages/Channel')).ChannelPage }),
      },
      {
        path: routes.resource,
        lazy: async () => ({ Component: (await import('@/pages/Resource')).ResourcePage }),
      },
      {
        path: routes.library,
        lazy: async () => ({ Component: (await import('@/pages/Library')).LibraryPage }),
      },
      {
        path: routes.myLibrary,
        lazy: async () => ({ Component: (await import('@/pages/MyLibrary')).MyLibraryPage }),
      },
      {
        path: routes.myLibrarySection,
        lazy: async () => ({ Component: (await import('@/pages/MyLibrary')).MyLibraryPage }),
      },
      {
        path: routes.accessibility,
        lazy: async () => ({ Component: (await import('@/pages/Statements')).AccessibilityPage }),
      },
      {
        path: routes.privacy,
        lazy: async () => ({ Component: (await import('@/pages/Statements')).PrivacyPage }),
      },
      // Not lazy: OldRouteRedirect imports NotFoundPage, so it is in the main bundle already
      { path: '*', Component: NotFoundPage },
    ],
  },
];

export function createAppRoutes(layout: LayoutOptions): RouteObject[] {
  return [{ element: <AppLayout {...layout} />, errorElement: <RouteError />, children: pageRoutes }];
}

export function createAppRouter(basename: string, layout: LayoutOptions) {
  return createBrowserRouter(createAppRoutes(layout), { basename });
}
