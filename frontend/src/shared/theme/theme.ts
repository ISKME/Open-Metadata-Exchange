import { createTheme, type Theme, type TypographyVariantsOptions } from '@mui/material/styles';
import {
  breakpoint,
  color,
  fontFamily,
  motion,
  radius,
  rootFontSize,
  shadow,
  space,
  targetSize,
  tile,
  type,
  type TypeStyle,
} from './tokens';

declare module '@mui/material/styles' {
  interface Palette {
    ome: typeof color;
    tile: typeof tile;
  }
  interface PaletteOptions {
    ome: typeof color;
    tile: typeof tile;
  }
}

export function pxToRem(px: number): string {
  return `${px / rootFontSize}rem`;
}

const belowMd = `@media (max-width:${breakpoint.md - 0.05}px)`;

function typeStyle(style: TypeStyle) {
  return {
    fontSize: pxToRem(style.size),
    fontWeight: style.weight,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing === 0 ? 'normal' : pxToRem(style.letterSpacing),
    textTransform: style.uppercase ? ('uppercase' as const) : ('none' as const),
    ...(style.compactSize && { [belowMd]: { fontSize: pxToRem(style.compactSize) } }),
  };
}

const typography: TypographyVariantsOptions = {
  fontFamily,
  htmlFontSize: rootFontSize,
  h1: typeStyle(type.pageTitle),
  h2: typeStyle(type.sectionTitle),
  h3: typeStyle(type.cardTitle),
  subtitle1: typeStyle(type.bodyStrong),
  body1: typeStyle(type.body),
  body2: typeStyle(type.small),
  overline: typeStyle(type.label),
  button: typeStyle(type.button),
};

export function transition(properties: readonly string[], duration: number = motion.fast): string {
  return properties.map((property) => `${property} ${duration}ms ${motion.easing}`).join(', ');
}

export const focusRing = {
  outline: `2px solid ${color.focus}`,
  outlineOffset: 2,
};

export function createOmeTheme(): Theme {
  return createTheme({
    palette: {
      primary: { main: color.brand, dark: color.brandStrong, light: color.brandTint, contrastText: color.onBrand },
      error: { main: color.danger, light: color.dangerTint, contrastText: color.onBrand },
      text: { primary: color.text, secondary: color.textMuted },
      background: { default: color.bg, paper: color.surface },
      divider: color.border,
      ome: color,
      tile,
    },
    typography,
    spacing: [...space],
    shape: { borderRadius: radius.md },
    breakpoints: { values: { xs: 0, ...breakpoint, xl: 1536 /* MUI default, no token */ } },
    transitions: {
      duration: { shortest: motion.fast, shorter: motion.fast, short: motion.base, standard: motion.base },
      easing: { easeInOut: motion.easing, easeOut: motion.easing },
    },
    components: {
      MuiScopedCssBaseline: {
        styleOverrides: {
          root: {
            color: color.text,
            backgroundColor: color.bg,
            // A ring only for the keyboard: a CMS may draw one on every focus, also after a click
            '& :focus:not(:focus-visible)': { outline: 'none' },
            flex: '1 0 auto',
            display: 'flex',
            flexDirection: 'column',
            '@media (prefers-reduced-motion: reduce)': {
              '& *, & *::before, & *::after': {
                animationDuration: '0.01ms !important',
                transitionDuration: '0.01ms !important',
              },
            },
          },
        },
      },
      MuiButtonBase: {
        defaultProps: { disableRipple: true },
        styleOverrides: { root: { '&.Mui-focusVisible': focusRing } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: targetSize,
            borderRadius: radius.md,
            paddingInline: space[4],
            transition: transition(['background-color', 'border-color', 'color', 'box-shadow', 'transform']),
            // A CMS such as DSpace underlines every hovered link, also one that looks like a button
            '&:hover': { textDecoration: 'none' },
            '&:active': { transform: `scale(${motion.pressScale})` },
          },
          contained: {
            '&:hover': { backgroundColor: color.brandStrong, boxShadow: shadow.md },
            '&:active': { boxShadow: shadow.sm },
          },
          outlined: {
            color: color.text,
            borderColor: color.borderStrong,
            backgroundColor: color.surface,
            '&:hover': { borderColor: color.text, backgroundColor: color.surfaceMuted },
          },
          text: { color: color.textBrand, '&:hover': { backgroundColor: color.brandTint } },
        },
      },
      MuiLink: {
        defaultProps: { underline: 'always' },
        styleOverrides: {
          root: {
            color: color.link,
            textUnderlineOffset: '0.15em',
            '&:focus-visible': focusRing,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            minHeight: targetSize,
            backgroundColor: color.surface,
            borderRadius: radius.md,
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: color.borderStrong,
              transition: transition(['border-color']),
            },
            '& .MuiOutlinedInput-notchedOutline legend': { transition: transition(['max-width']) },
            '&:hover:not(.Mui-focused) .MuiOutlinedInput-notchedOutline': { borderColor: color.text },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: color.focus, borderWidth: 2 },
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            minHeight: targetSize,
            transition: transition(['background-color', 'color']),
            '&:hover': { backgroundColor: color.surfaceMuted },
            '&.Mui-focusVisible': { ...focusRing, outlineOffset: -2, backgroundColor: color.surfaceMuted },
            '&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible': {
              backgroundColor: color.brandTint,
              color: color.textBrand,
              fontWeight: 600,
            },
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { outlined: { borderColor: color.border, borderRadius: radius.lg } },
      },
    },
    // MUI needs 25 shadows: elevation 1 and 2 are sm, higher is md
    shadows: ['none', shadow.sm, shadow.sm, ...Array<string>(22).fill(shadow.md)] as Theme['shadows'],
  });
}
