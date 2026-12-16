import { ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { createOmeTheme } from '@/shared/theme';
import {
  ActiveFilter,
  Button,
  EntityHeader,
  EmptyState,
  ErrorState,
  FilterGroup,
  FilterPanel,
  LoadingState,
  PageHeader,
  Pagination,
  SearchField,
  SelectField,
  TabLinks,
  withValue,
} from '.';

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

describe('Pagination', () => {
  function renderPages(page: number, pageCount: number, onNavigate = vi.fn()) {
    return render(
      <MemoryRouter>
        <ThemeProvider theme={createOmeTheme()}>
          <Pagination
            label="Pages of results"
            page={page}
            pageCount={pageCount}
            pathOf={(to) => `/list?page=${to}`}
            onNavigate={onNavigate}
          />
        </ThemeProvider>
      </MemoryRouter>,
    );
  }

  test('is not there for one page, nor past the last page', () => {
    renderPages(1, 1);
    expect(screen.queryByRole('navigation')).toBeNull();
    renderPages(7, 2);
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  test('marks the current page and links to the pages around it', () => {
    renderPages(5, 10);
    const pages = within(screen.getByRole('navigation', { name: 'Pages of results' }));
    expect(pages.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Previous',
      '1',
      '4',
      '5',
      '6',
      '10',
      'Next',
    ]);
    expect(pages.getByRole('link', { name: 'Page 5' }).getAttribute('aria-current')).toBe('page');
    expect(pages.getByRole('link', { name: 'Next' }).getAttribute('href')).toBe('/list?page=6');
  });

  test('has no Previous on the first page and no Next on the last', () => {
    renderPages(1, 2);
    expect(screen.queryByRole('link', { name: 'Previous' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Next' })).toBeTruthy();
  });

  test('tells the page about every link that is used, so the page can move focus', () => {
    const onNavigate = vi.fn();
    renderPages(2, 3, onNavigate);
    fireEvent.click(screen.getByRole('link', { name: 'Next' }));
    fireEvent.click(screen.getByRole('link', { name: 'Page 1' }));
    fireEvent.click(screen.getByRole('link', { name: 'Previous' }));
    expect(onNavigate).toHaveBeenCalledTimes(3);
  });
});

describe('ActiveFilter', () => {
  test('is a button that removes its filter, also from the keyboard', async () => {
    const onRemove = vi.fn();
    renderWithTheme(<ActiveFilter label="Biology" onRemove={onRemove} />);
    const chip = screen.getByRole('button', { name: 'Remove filter Biology' });

    fireEvent.click(chip);
    chip.focus();
    fireEvent.keyUp(chip, { key: 'Backspace' });

    expect(onRemove).toHaveBeenCalledTimes(2);
  });
});

describe('SelectField', () => {
  test('is a select named by its label that gives the chosen value', () => {
    const onChange = vi.fn();
    renderWithTheme(
      <SelectField
        label="Sort"
        value="a"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('FilterGroup', () => {
  test('is a group of checkboxes named by the legend, each with its count', () => {
    const onChange = vi.fn();
    renderWithTheme(
      <FilterGroup
        legend="Channel"
        options={[{ value: 'ome.openstax', label: 'OpenStax', count: 2 }]}
        selected={[]}
        onChange={onChange}
      />,
    );
    const group = within(screen.getByRole('group', { name: 'Channel' }));
    fireEvent.click(group.getByRole('checkbox', { name: 'OpenStax 2' }));
    expect(onChange).toHaveBeenCalledWith(['ome.openstax']);
  });
});

describe('FilterPanel', () => {
  test('names its button on a phone Filters, with the number of filters set', () => {
    renderWithTheme(
      <FilterPanel activeCount={2}>
        <p>The filters</p>
      </FilterPanel>,
    );
    const toggle = screen.getByRole('button', { name: 'Filters (2)', hidden: true });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);
    expect(toggle.textContent).toBe('Hide filters');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  test('leaves the number out when no filter is set', () => {
    renderWithTheme(
      <FilterPanel activeCount={0}>
        <p>The filters</p>
      </FilterPanel>,
    );
    expect(screen.getByRole('button', { name: 'Filters', hidden: true })).toBeTruthy();
  });
});

describe('withValue', () => {
  const options = [{ value: '', label: 'All' }];

  test('adds a value no option has, so the select shows it', () => {
    expect(withValue(options, 'Gone')).toEqual([...options, { value: 'Gone', label: 'Gone' }]);
  });

  test('keeps the options when one has the value', () => {
    expect(withValue(options, '')).toBe(options);
  });
});

describe('EntityHeader', () => {
  test('makes the title the h1 and keeps the action beside it', () => {
    renderWithTheme(
      <EntityHeader kind="Channel" title="OpenStax" meta="2 resources" tile={<span />} action={<Button>Do</Button>} />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'OpenStax' })).toBeTruthy();
    expect(screen.getByText('Channel')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Do' })).toBeTruthy();
  });
});

describe('TabLinks', () => {
  const links = [
    { key: 'home', label: 'Home', to: '/' },
    { key: 'explore', label: 'Explore', to: '/explore' },
  ] as const;

  test('marks the active tab as the page, without a current path', () => {
    renderWithTheme(
      <MemoryRouter>
        <TabLinks label="Main" links={links} active="explore" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Explore' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
  });

  test('marks the active tab as the section when the current path is another page', () => {
    renderWithTheme(
      <MemoryRouter>
        <TabLinks label="Main" links={links} active="explore" currentPath="/channels/ome.openstax" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Explore' }).getAttribute('aria-current')).toBe('true');
  });
});
