import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { StatusLine } from './StatusLine';

test('is a status with its text that a page can move the focus to', () => {
  const ref = createRef<HTMLParagraphElement>();
  render(<StatusLine ref={ref}>3 resources</StatusLine>, { wrapper: ThemeWrapper });

  ref.current?.focus();

  const status = screen.getByRole('status');
  expect(status.textContent).toBe('3 resources');
  expect(document.activeElement).toBe(status);
});

test('hidden from sight, it is still a status with its text for a screen reader', () => {
  render(<StatusLine visuallyHidden>No channels</StatusLine>, { wrapper: ThemeWrapper });
  expect(screen.getByRole('status').textContent).toBe('No channels');
});
