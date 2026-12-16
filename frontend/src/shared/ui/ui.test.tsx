import { ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { createOmeTheme } from '@/shared/theme';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, SearchField } from '.';

function renderWithTheme(element: ReactElement) {
  return render(<ThemeProvider theme={createOmeTheme()}>{element}</ThemeProvider>);
}

describe('SearchField', () => {
  test('sends the query without spaces around it', () => {
    const onSearch = vi.fn();
    renderWithTheme(<SearchField label="Search resources" onSearch={onSearch} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search resources' }), { target: { value: '  biology ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(onSearch).toHaveBeenCalledWith('biology');
  });

  test('is a search landmark', () => {
    renderWithTheme(<SearchField label="Search resources" onSearch={vi.fn()} />);
    expect(screen.getByRole('search')).toBeTruthy();
  });

  test('a new query replaces the text and keeps the focus in the field', () => {
    const theme = createOmeTheme();
    const field = (query: string) => (
      <ThemeProvider theme={theme}>
        <SearchField label="Search resources" query={query} onSearch={vi.fn()} />
      </ThemeProvider>
    );
    const { rerender } = render(field('python'));
    const input = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search resources' });
    input.focus();

    rerender(field('biology'));

    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search resources' }).value).toBe('biology');
    expect(document.activeElement).toBe(input);
  });
});

describe('Button', () => {
  test('maps the Figma variants onto MUI', () => {
    renderWithTheme(
      <>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Primary' }).className).toContain('MuiButton-contained');
    expect(screen.getByRole('button', { name: 'Secondary' }).className).toContain('MuiButton-outlined');
    expect(screen.getByRole('button', { name: 'Ghost' }).className).toContain('MuiButton-text');
  });
});

describe('PageHeader', () => {
  test('gives the page its one h1', () => {
    renderWithTheme(<PageHeader title="Explore" description="All channels" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Explore' })).toBeTruthy();
    expect(screen.getByText('All channels')).toBeTruthy();
  });
});

describe('States', () => {
  test('loading is announced as a status', () => {
    renderWithTheme(<LoadingState />);
    expect(screen.getByRole('status').textContent).toContain('Loading');
  });

  test('empty shows why and what to do', () => {
    renderWithTheme(<EmptyState title="No resources yet" action={<Button>Explore</Button>} />);
    expect(screen.getByText('No resources yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Explore' })).toBeTruthy();
  });

  test('an error is an alert with a retry', () => {
    const onRetry = vi.fn();
    renderWithTheme(<ErrorState message="The node could not be reached." onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toContain('The node could not be reached.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  test('an error without onRetry has no button', () => {
    renderWithTheme(<ErrorState />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
