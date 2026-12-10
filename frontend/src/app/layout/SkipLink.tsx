import Link from '@mui/material/Link';
import type { MouseEvent } from 'react';
import { focusRing } from '@/shared/theme';
import { visuallyHiddenSx } from '@/shared/ui';

// Moves focus itself, so the URL and the router stay as they are
export function SkipLink({ targetId }: { targetId: string }) {
  function skip(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    document.getElementById(targetId)?.focus();
  }

  return (
    <Link
      href={`#${targetId}`}
      onClick={skip}
      sx={(theme) => ({
        '&:not(:focus)': visuallyHiddenSx,
        alignSelf: 'flex-start',
        padding: theme.spacing(3, 4),
        backgroundColor: theme.palette.ome.surface,
        ...theme.typography.subtitle1,
        '&:focus': focusRing,
      })}
    >
      Skip to content
    </Link>
  );
}
