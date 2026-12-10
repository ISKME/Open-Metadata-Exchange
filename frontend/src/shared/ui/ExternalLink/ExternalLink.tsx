import NorthEast from '@mui/icons-material/NorthEast';
import MuiButton from '@mui/material/Button';
import Link from '@mui/material/Link';
import type { ReactNode } from 'react';
import type { WebAddress } from '@/shared/lib';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden';

interface ExternalLinkProps {
  href: WebAddress;
  children: ReactNode;
}

function NewTabNote() {
  return <VisuallyHidden> (new tab)</VisuallyHidden>;
}

export function ExternalLink({ href, children }: ExternalLinkProps) {
  return (
    <Link href={href} target="_blank" rel="noopener">
      {children}
      <NorthEast aria-hidden fontSize="inherit" sx={{ marginInlineStart: 0.5, verticalAlign: 'middle' }} />
      <NewTabNote />
    </Link>
  );
}

export function ExternalButtonLink({ href, children }: ExternalLinkProps) {
  return (
    <MuiButton
      component="a"
      href={href}
      target="_blank"
      rel="noopener"
      variant="outlined"
      color="primary"
      endIcon={<NorthEast aria-hidden />}
    >
      {children}
      <NewTabNote />
    </MuiButton>
  );
}
