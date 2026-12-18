import { render, screen, within } from '@testing-library/react';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { AccessibilityPage } from './AccessibilityPage';
import { PrivacyPage } from './PrivacyPage';

test('the accessibility statement names the standard, its status and where to report a problem', () => {
  render(<AccessibilityPage />, { wrapper: ThemeWrapper });
  expect(screen.getByRole('heading', { level: 1, name: 'Accessibility statement' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Conformance status' }).textContent).toContain('WCAG) 2.2 at level AA');
  const feedback = screen.getByRole('region', { name: 'Feedback' });
  expect(within(feedback).getByRole('link').getAttribute('href')).toBe(
    'https://github.com/ISKME/Open-Metadata-Exchange/issues',
  );
});

test('the privacy statement says what the node and the browser keep, and that there are no cookies', () => {
  render(<PrivacyPage />, { wrapper: ThemeWrapper });
  expect(screen.getByRole('heading', { level: 1, name: 'Privacy statement' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'What the node keeps' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'What your browser keeps' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'What OME does not do' }).textContent).toContain('No cookies.');
});
