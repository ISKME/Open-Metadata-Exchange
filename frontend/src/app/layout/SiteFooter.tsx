import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { routes } from '@/shared/config/routes';
import { AppLink } from '@/shared/ui';

export interface SiteFooterProps {
  nodeHost: string;
  cmsUrl?: string;
}

export function SiteFooter({ nodeHost, cmsUrl }: SiteFooterProps) {
  return (
    <Stack
      component="footer"
      direction={{ xs: 'column', sm: 'row' }}
      spacing={{ xs: 3, sm: 5 }}
      sx={{ paddingBlock: 5, flexWrap: 'wrap', typography: 'body2' }}
    >
      <Typography variant="body2" color="text.secondary">
        OME node at {nodeHost}
      </Typography>
      {cmsUrl && <Link href={cmsUrl}>Back to the library website</Link>}
      <AppLink to={routes.accessibility}>Accessibility</AppLink>
      <AppLink to={routes.privacy}>Privacy</AppLink>
      <Typography variant="body2" color="text.secondary">
        OME {__OME_VERSION__}
      </Typography>
    </Stack>
  );
}
