import type { SxProps, Theme } from '@mui/material/styles';
import { createOmeTheme } from '@/shared/theme';
import { activeLineSx } from './tabLinksSx';

const theme = createOmeTheme();

function stylesOf(sx: SxProps<Theme>): Record<string, unknown> {
  if (typeof sx !== 'function') throw new Error('Expected sx as a function of the theme');
  return sx(theme) as Record<string, unknown>;
}

test('without an active tab the line is hidden', () => {
  expect(stylesOf(activeLineSx(null, true, undefined))).toMatchObject({ inlineSize: 0, opacity: 0 });
});
