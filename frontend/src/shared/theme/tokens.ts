export const color = {
  brand: '#1f6b45',
  brandStrong: '#175236',
  brandTint: '#e8f3ec',
  onBrand: '#ffffff',
  text: '#111827',
  textMuted: '#4b5563',
  textBrand: '#175236',
  link: '#1d4ed8',
  focus: '#1d4ed8',
  bg: '#f6f7f9',
  surface: '#ffffff',
  surfaceMuted: '#eef0f3',
  border: '#e5e7eb',
  // 4.8:1 on surface: the edge of a field needs 3:1 (WCAG 1.4.11)
  borderStrong: '#6b7280',
  danger: '#b42318',
  dangerTint: '#fdecea',
  infoTint: '#e8effd',
} as const;

// Background and text of the channel tiles. The channel pages will pick one per channel.
export const tile = [
  { bg: '#e8f3ec', fg: '#175236' },
  { bg: '#e8effd', fg: '#1e3a8a' },
  { bg: '#fdf3e1', fg: '#8a4b08' },
  { bg: '#fdebef', fg: '#9b1c3c' },
  { bg: '#f1ecfd', fg: '#5b21b6' },
  { bg: '#e3f5f3', fg: '#115e59' },
] as const;

// The system font of the device: no font files from other sites (proposal, "Styling and UI").
// Figma uses Inter as a stand-in.
export const fontFamily = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const rootFontSize = 16;

export interface TypeStyle {
  size: number;
  weight: 400 | 600 | 700;
  lineHeight: number;
  letterSpacing: number;
  uppercase?: boolean;
  compactSize?: number;
}

// Sizes in px as in Figma, the theme turns them into rem.
export const type = {
  pageTitle: { size: 28, compactSize: 24, weight: 700, lineHeight: 1.25, letterSpacing: -0.2 },
  sectionTitle: { size: 20, compactSize: 18, weight: 600, lineHeight: 1.3, letterSpacing: 0 },
  cardTitle: { size: 16, weight: 600, lineHeight: 1.4, letterSpacing: 0 },
  body: { size: 15, weight: 400, lineHeight: 1.5, letterSpacing: 0 },
  bodyStrong: { size: 15, weight: 600, lineHeight: 1.5, letterSpacing: 0 },
  small: { size: 13, weight: 400, lineHeight: 1.45, letterSpacing: 0 },
  label: { size: 12, weight: 600, lineHeight: 1.3, letterSpacing: 0.6, uppercase: true },
  button: { size: 14, weight: 600, lineHeight: 1.2, letterSpacing: 0 },
} as const satisfies Record<string, TypeStyle>;

// space/0 to space/8 in px. The theme's spacing(n) returns space[n].
export const space = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const;

export const radius = { sm: 4, md: 8, lg: 12, full: 999 } as const;

export const shadow = {
  sm: '0 1px 2px rgba(17, 24, 39, 0.06)',
  md: '0 4px 12px -2px rgba(17, 24, 39, 0.1)',
} as const;

// Widths in px from which a layout applies: phone below sm.
export const breakpoint = { sm: 600, md: 900, lg: 1200 } as const;

export const contentMaxWidth = 1200;

// The smallest touch target (WCAG 2.5.8 asks for 24, we use 44).
export const targetSize = 44;

export const iconSize = { md: 24, lg: 32 } as const;

export const pillHeight = { tag: 28, filter: 32 } as const;

export const brandEdgeAlpha = 0.35;

export const tileSize = { sm: 40, lg: 64 } as const;

export const filterWidth = 320;

export const textMeasure = 640;

export const motion = {
  fast: 120,
  base: 200,
  slow: 280,
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
  pressScale: 0.97,
} as const;
