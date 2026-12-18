import { alpha, type Breakpoint, type CSSObject, type SxProps, type Theme } from '@mui/material/styles';
import { focusRing, transition } from '@/shared/theme';
import { brandEdgeAlpha, motion } from '@/shared/theme/tokens';

const ACTIVE_LINE = 3;

export interface ActiveLine {
  left: number;
  width: number;
}

type Styles = CSSObject;

function asMenu(theme: Theme, menuBelow: Breakpoint | undefined, styles: Styles): Styles {
  return menuBelow ? { [theme.breakpoints.down(menuBelow)]: styles } : {};
}

export const navSx =
  (menuBelow: Breakpoint | undefined): SxProps<Theme> =>
  (theme) => ({
    overflowX: 'auto',
    ...asMenu(theme, menuBelow, { overflow: 'visible' }),
  });

export const menuButtonSx =
  (menuBelow: Breakpoint): SxProps<Theme> =>
  (theme) => ({
    display: 'none',
    [theme.breakpoints.down(menuBelow)]: { display: 'block' },
  });

export const listSx =
  (menuBelow: Breakpoint | undefined): SxProps<Theme> =>
  (theme) => ({
    display: 'flex',
    gap: 1,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    ...asMenu(theme, menuBelow, { flexDirection: 'column', gap: 0, paddingBlockEnd: 2 }),
  });

function underline(theme: Theme): Styles {
  return {
    content: '""',
    position: 'absolute',
    insetInline: 0,
    insetBlockEnd: 0,
    blockSize: ACTIVE_LINE,
    backgroundColor: alpha(theme.palette.ome.brand, brandEdgeAlpha),
    transform: 'scaleX(0)',
    transformOrigin: 'left',
    transition: transition(['transform'], motion.base),
  };
}

function menuItem(theme: Theme): Styles {
  return {
    borderInlineStart: `${ACTIVE_LINE}px solid transparent`,
    '&::after': { display: 'none' },
    '&:hover': { backgroundColor: theme.palette.ome.surfaceMuted },
    '&[aria-current]': {
      borderInlineStartColor: theme.palette.ome.brand,
      backgroundColor: theme.palette.ome.brandTint,
    },
  };
}

export const linkSx =
  (menuBelow: Breakpoint | undefined): SxProps<Theme> =>
  (theme) => ({
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    minHeight: theme.spacing(7),
    paddingInline: 3,
    ...theme.typography.subtitle1,
    whiteSpace: 'nowrap',
    textDecoration: 'none',
    color: theme.palette.ome.textMuted,
    transition: transition(['color', 'background-color']),
    '&::after': underline(theme),
    '&:hover': { color: theme.palette.ome.text, textDecoration: 'none' },
    '&:hover:not([aria-current])::after': { transform: 'scaleX(1)' },
    // Inside the tab: the scrolling nav would clip a ring outside it
    '&:focus-visible': { ...focusRing, outlineOffset: -2 },
    '&[aria-current]': { color: theme.palette.ome.text },
    ...asMenu(theme, menuBelow, menuItem(theme)),
  });

export const activeLineSx =
  (line: ActiveLine | null, slides: boolean, menuBelow: Breakpoint | undefined): SxProps<Theme> =>
  (theme) => ({
    position: 'absolute',
    insetBlockEnd: 0,
    insetInlineStart: 0,
    blockSize: ACTIVE_LINE,
    inlineSize: line?.width ?? 0,
    transform: `translateX(${line?.left ?? 0}px)`,
    opacity: line ? 1 : 0,
    backgroundColor: theme.palette.ome.brand,
    pointerEvents: 'none',
    transition: slides ? transition(['transform', 'inline-size', 'opacity'], motion.slow) : 'none',
    ...asMenu(theme, menuBelow, { display: 'none' }),
  });
