import { render, screen } from '@testing-library/react';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { Button, DoneLabel } from './Button';

test('a done button looks like the primary button with a check, whatever its variant', () => {
  render(
    <Button variant="secondary" done>
      Subscribed
    </Button>,
    { wrapper: ThemeWrapper },
  );
  const button = screen.getByRole('button', { name: 'Subscribed' });
  expect(button.className).toMatch(/MuiButton-contained/);
  expect(button.querySelector('svg[data-testid="CheckIcon"]')).toBeTruthy();
});

test('a button that is not done keeps its variant and has no check', () => {
  render(<Button variant="secondary">Subscribe</Button>, { wrapper: ThemeWrapper });
  const button = screen.getByRole('button', { name: 'Subscribe' });
  expect(button.className).toMatch(/MuiButton-outlined/);
  expect(button.querySelector('svg')).toBeNull();
});

test('a done link opens in a new tab', () => {
  render(
    <Button done href="https://dspace.example/items/1" target="_blank" rel="noopener">
      Saved
    </Button>,
    { wrapper: ThemeWrapper },
  );
  const link = screen.getByRole('link', { name: 'Saved' });
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener');
  expect(link.className).toMatch(/MuiButton-contained/);
});

test('a done label looks like a done button, but is no button and is out of the Tab order', () => {
  render(<DoneLabel>Saved</DoneLabel>, { wrapper: ThemeWrapper });
  const label = screen.getByText('Saved');
  expect(screen.queryByRole('button')).toBeNull();
  expect(label.getAttribute('tabindex')).toBe('-1');
  expect(label.className).toMatch(/MuiButton-contained/);
  expect(label.querySelector('svg[data-testid="CheckIcon"]')).toBeTruthy();
});
