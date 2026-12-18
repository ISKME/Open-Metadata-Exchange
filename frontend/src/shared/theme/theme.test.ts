import { createOmeTheme, pxToRem } from './theme';
import { color, space, targetSize, type } from './tokens';

describe('createOmeTheme', () => {
  const theme = createOmeTheme();

  test('takes its colours from the tokens', () => {
    expect(theme.palette.primary.main).toBe(color.brand);
    expect(theme.palette.text.primary).toBe(color.text);
    expect(theme.palette.error.main).toBe(color.danger);
    expect(theme.palette.ome.link).toBe(color.link);
  });

  test('takes its type sizes from the tokens, in rem', () => {
    expect(theme.typography.h1.fontSize).toBe(pxToRem(type.pageTitle.size));
    expect(theme.typography.body1.fontSize).toBe(pxToRem(type.body.size));
    expect(theme.typography.overline.textTransform).toBe('uppercase');
  });

  test('spacing(n) is space/n of the tokens', () => {
    expect(theme.spacing(4)).toBe(`${space[4]}px`);
    expect(theme.spacing(7)).toBe(`${space[7]}px`);
  });

  test('buttons and fields are at least one touch target high', () => {
    expect(theme.components?.MuiButton?.styleOverrides?.root).toMatchObject({ minHeight: targetSize });
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.root).toMatchObject({ minHeight: targetSize });
  });

  test('field edges use the strong border, and focus shows a ring', () => {
    expect(theme.components?.MuiOutlinedInput?.styleOverrides?.root).toMatchObject({
      '& .MuiOutlinedInput-notchedOutline': { borderColor: color.borderStrong },
    });
    expect(theme.components?.MuiButtonBase?.styleOverrides?.root).toMatchObject({
      '&.Mui-focusVisible': { outline: `2px solid ${color.focus}` },
    });
  });

  test('has the 25 shadows MUI needs', () => {
    expect(theme.shadows).toHaveLength(25);
  });

  test('turns animations off when the device asks for reduced motion', () => {
    expect(theme.components?.MuiScopedCssBaseline?.styleOverrides?.root).toHaveProperty([
      '@media (prefers-reduced-motion: reduce)',
    ]);
  });
});

describe('pxToRem', () => {
  test('divides by the root font size', () => {
    expect(pxToRem(16)).toBe('1rem');
    expect(pxToRem(28)).toBe('1.75rem');
  });
});
