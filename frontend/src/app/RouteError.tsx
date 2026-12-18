import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { routes } from '@/shared/config/routes';
import { AppLink, ErrorState } from '@/shared/ui';
import { documentTitle } from './layout/navigation';

export function RouteError() {
  const error = useRouteError();
  useEffect(() => {
    document.title = documentTitle('Error');
  }, []);
  useEffect(() => {
    // React Router logs render errors itself, but not a failed route lazy() or loader
    console.error(error);
  }, [error]);
  return (
    <ErrorState
      title="This page could not be shown"
      titleAs="h1"
      message="Try again, or come back later."
      onRetry={() => window.location.reload()}
      action={<AppLink to={routes.home}>Go to Home</AppLink>}
    />
  );
}
