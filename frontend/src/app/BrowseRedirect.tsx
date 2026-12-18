import { Navigate, useLocation } from 'react-router';
import { browseRedirectPath } from '@/shared/config/routes';

export function BrowseRedirect() {
  const { search } = useLocation();
  return <Navigate to={browseRedirectPath(search)} replace />;
}
