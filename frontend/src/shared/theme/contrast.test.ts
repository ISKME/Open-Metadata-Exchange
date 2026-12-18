import { contrastRatio } from './contrast';
import { color, tile } from './tokens';

const TEXT = 4.5;
const NON_TEXT = 3;

const textPairs: [string, string, string][] = [
  ['body text on the page', color.text, color.bg],
  ['body text on a panel', color.text, color.surface],
  ['muted text on the page', color.textMuted, color.bg],
  ['muted text on a hovered row, a subject chip or a count badge', color.textMuted, color.surfaceMuted],
  ['a link on a panel', color.link, color.surface],
  ['a link on a hovered row', color.link, color.surfaceMuted],
  ['green text on the page, such as Clear filters', color.textBrand, color.bg],
  ['the chosen option of a menu and an active filter chip', color.textBrand, color.brandTint],
  ['the text of a filled button', color.onBrand, color.brand],
  ['the text of a hovered filled button', color.onBrand, color.brandStrong],
  ['an error message', color.danger, color.dangerTint],
  ...tile.map(({ bg, fg }): [string, string, string] => [`the initials on the tile ${bg}`, fg, bg]),
];

const nonTextPairs: [string, string, string][] = [
  ['the edge of a field or an empty checkbox', color.borderStrong, color.surface],
  ['a ticked checkbox on a panel', color.brand, color.surface],
  ['the check in a ticked checkbox', color.onBrand, color.brand],
  ['the focus ring on the page', color.focus, color.bg],
  ['the focus ring on a chosen menu option', color.focus, color.brandTint],
  ['the line under the current tab', color.brand, color.surface],
  ['the icon of an error state', color.danger, color.dangerTint],
];

test('contrastRatio is the same both ways, 1 for one colour, and refuses a colour name', () => {
  expect(contrastRatio(color.onBrand, color.brand)).toBeCloseTo(6.47, 2);
  expect(contrastRatio(color.brand, color.onBrand)).toBeCloseTo(6.47, 2);
  expect(contrastRatio(color.brand, color.brand)).toBe(1);
  expect(() => contrastRatio('green', color.surface)).toThrow('#rrggbb');
});

test.each(textPairs)('%s has text contrast', (_name, foreground, background) => {
  expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(TEXT);
});

test.each(nonTextPairs)('%s has non-text contrast', (_name, foreground, background) => {
  expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(NON_TEXT);
});
