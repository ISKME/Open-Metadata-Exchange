import { Navigate, useLocation } from 'react-router';
import { NotFoundPage } from '@/pages/NotFound';
import { newPathForOldRoute } from '@/shared/config/routes';

export function OldRouteRedirect() {
  const { pathname, search, hash } = useLocation();
  const newPath = newPathForOldRoute(pathname);
  if (!newPath) return <NotFoundPage />;
  return <Navigate to={`${newPath}${search}${hash}`} replace />;
}
