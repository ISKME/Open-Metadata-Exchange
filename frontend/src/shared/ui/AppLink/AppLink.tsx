import MuiLink, { type LinkProps as MuiLinkProps } from '@mui/material/Link';
import { Link as RouterLink, type LinkProps as RouterLinkProps } from 'react-router';

export type AppLinkProps = Omit<MuiLinkProps, 'href' | 'component'> & Pick<RouterLinkProps, 'to' | 'replace' | 'state'>;

export function AppLink(props: AppLinkProps) {
  return <MuiLink component={RouterLink} {...props} />;
}
