import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { StatusLine } from './StatusLine';

test('is a status a page can move the focus to', () => {
  const ref = createRef<HTMLParagraphElement>();
  render(<StatusLine ref={ref}>3 resources</StatusLine>, { wrapper: ThemeWrapper });

  ref.current?.focus();

  const status = screen.getByRole('status');
  expect(status.textContent).toBe('3 resources');
  expect(status.tagName).toBe('P');
  expect(document.activeElement).toBe(status);
});

test('can be read by a screen reader alone', () => {
  render(<StatusLine visuallyHidden>No channels</StatusLine>, { wrapper: ThemeWrapper });
  expect(getComputedStyle(screen.getByRole('status')).position).toBe('absolute');
});
