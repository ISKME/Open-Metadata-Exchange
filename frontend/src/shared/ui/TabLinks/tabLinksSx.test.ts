import type { SxProps, Theme } from '@mui/material/styles';
import { createOmeTheme } from '@/shared/theme';
import { activeLineSx, linkSx, listSx, navSx } from './tabLinksSx';

const theme = createOmeTheme();
const phone = theme.breakpoints.down('md');

function stylesOf(sx: SxProps<Theme>): Record<string, unknown> {
  if (typeof sx !== 'function') throw new Error('Expected sx as a function of the theme');
  return sx(theme) as Record<string, unknown>;
}

test.each([
  ['nav', navSx],
  ['list', listSx],
  ['link', linkSx],
  ['active line', (menuBelow: 'md' | undefined) => activeLineSx(null, false, menuBelow)],
])('the %s only gets menu styles below the breakpoint of the menu', (_, sxOf) => {
  expect(stylesOf(sxOf(undefined))).not.toHaveProperty([phone]);
  expect(stylesOf(sxOf('md'))).toHaveProperty([phone]);
});

test('the active line sits under the active tab and only slides after the first paint', () => {
  const before = stylesOf(activeLineSx({ left: 40, width: 80 }, false, undefined));
  expect(before).toMatchObject({ inlineSize: 80, transform: 'translateX(40px)', opacity: 1, transition: 'none' });
  expect(stylesOf(activeLineSx({ left: 40, width: 80 }, true, undefined)).transition).not.toBe('none');
});

test('without an active tab the line is hidden', () => {
  expect(stylesOf(activeLineSx(null, true, undefined))).toMatchObject({ inlineSize: 0, opacity: 0 });
});
