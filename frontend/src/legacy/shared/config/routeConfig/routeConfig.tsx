// routeConfig.tsx
import { RouteObject } from 'react-router';
import { routes } from '@/shared/config/routes';
import { NotFoundPage } from 'pages/NotFoundPage';
import { MicrositeCollections } from 'pages/MicrositeCollections';
import IMLSThemeProvider from 'shared/theme/IMLSThemeProvider';

export enum AppRoutes {
  MICROSITE = 'microsite',
  NOT_FOUND = 'not_found',
}

export const RoutePath: Record<AppRoutes, string> = {
  [AppRoutes.MICROSITE]: routes.library,
  [AppRoutes.NOT_FOUND]: '*',
};

export const routeConfig: Record<AppRoutes, RouteObject> = {
  [AppRoutes.MICROSITE]: {
    path: RoutePath.microsite,
    element: (
      <IMLSThemeProvider>
        <MicrositeCollections />
      </IMLSThemeProvider>
    ),
  },
  [AppRoutes.NOT_FOUND]: {
    path: RoutePath.not_found,
    element: <NotFoundPage />,
  },
};
