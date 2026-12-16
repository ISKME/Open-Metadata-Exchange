import { render, screen } from '@testing-library/react';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { NodeLibraryLabel } from './NodeLibraryLabel';

test('says Your library as text, not as a button, and tells a screen reader whose library', () => {
  render(<NodeLibraryLabel />, { wrapper: ThemeWrapper });
  const label = screen.getByText(/^Your library/);
  expect(label.textContent).toBe('Your library, shared by the library of this node');
  expect(screen.queryByRole('button')).toBeNull();
  expect(label.hasAttribute('tabindex')).toBe(false);
});
