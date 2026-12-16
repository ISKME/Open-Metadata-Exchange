import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { loadErrorMessage } from '@/api';
import { searchStatus, useResources, type SearchResult } from '@/entities/resource';
import { routes, searchPath, searchStateOf, type SearchState } from '@/shared/config/routes';
import { filterWidth, iconSize, targetSize } from '@/shared/theme/tokens';
import {
  ActiveFilter,
  AppLink,
  Button,
  EmptyState,
  ErrorState,
  FilterGroup,
  FilterPanel,
  PageHeader,
  Pagination,
  SearchField,
  SelectField,
} from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';
import { activeFilters, channelOptions, sortOptions, subjectOptions, withoutFilters } from './searchFilters';

interface SearchControlsProps {
  search: SearchState;
  result: SearchResult | undefined;
  onChange: (next: SearchState) => void;
}

function SortSelect({ search, onChange }: Omit<SearchControlsProps, 'result'>) {
  return (
    <SelectField
      label="Sort"
      value={search.sort}
      options={sortOptions}
      onChange={(sort) => onChange({ ...search, sort, page: 1 })}
    />
  );
}

function Filters({ search, result, onChange }: SearchControlsProps) {
  return (
    <FilterPanel activeCount={search.channels.length + search.subjects.length}>
      <Stack spacing={5} useFlexGap>
        <Box sx={{ display: { md: 'none' } }}>
          <SortSelect search={search} onChange={onChange} />
        </Box>
        <FilterGroup
          legend="Channel"
          options={channelOptions(result)}
          selected={search.channels}
          onChange={(channels) => onChange({ ...search, channels, page: 1 })}
        />
        <FilterGroup
          legend="Subject area"
          options={subjectOptions(result)}
          selected={search.subjects}
          onChange={(subjects) => onChange({ ...search, subjects, page: 1 })}
        />
      </Stack>
    </FilterPanel>
  );
}

function SearchResults({ search, onChange }: Omit<SearchControlsProps, 'result'>) {
  const { data: result, isPending, isPlaceholderData, isError, error, refetch } = useResources(search);
  const retry = () => void refetch();
  const searching = isPending || isPlaceholderData;
  const statusRef = useRef<HTMLElement>(null);
  const active = activeFilters(search, result);

  const focusStatus = () => statusRef.current?.focus();

  function change(next: SearchState) {
    onChange(next);
    focusStatus();
  }

  function noResults(lastPage: number) {
    if (search.page > lastPage) {
      return (
        <EmptyState
          title="This page is past the last page of results"
          action={<AppLink to={searchPath({ ...search, page: lastPage })}>Go to page {lastPage}</AppLink>}
        />
      );
    }
    const filtered = active.length > 0;
    return (
      <EmptyState
        title="No resources found"
        message={
          filtered ? 'Try other words, or search without the filters.' : 'Try other words, or explore the channels.'
        }
        action={
          <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
            {filtered && (
              <Button variant="secondary" onClick={() => change(withoutFilters(search))}>
                Search without filters
              </Button>
            )}
            <AppLink to={routes.explore}>Explore channels</AppLink>
          </Stack>
        }
      />
    );
  }

  function content() {
    if (isPending) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', paddingBlock: 7 }}>
          <CircularProgress size={iconSize.lg} aria-hidden />
        </Box>
      );
    }
    if (!result) {
      return <ErrorState title="The search could not be done" message={loadErrorMessage(error)} onRetry={retry} />;
    }
    return (
      <>
        {isError && (
          <ErrorState title="The results could not be refreshed" message={loadErrorMessage(error)} onRetry={retry} />
        )}
        {result.resources.length === 0 ? (
          noResults(result.pageCount)
        ) : (
          <ResourceList result={result} linkState={{ fromSearch: searchPath(search) }} />
        )}
        <Pagination
          label="Pages of results"
          page={search.page}
          pageCount={result.pageCount}
          pathOf={(page) => searchPath({ ...search, page })}
          onNavigate={focusStatus}
        />
      </>
    );
  }

  return (
    <Stack spacing={5}>
      <Stack direction="row" spacing={4} sx={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 3, minBlockSize: targetSize }}>
          <Typography ref={statusRef} role="status" variant="body1" tabIndex={-1}>
            {searchStatus({ query: search.query, result, searching })}
          </Typography>
          {active.map((filter) => (
            <ActiveFilter key={filter.key} label={filter.label} onRemove={() => change(filter.without)} />
          ))}
          {active.length > 0 && (
            <Button variant="ghost" onClick={() => change(withoutFilters(search))}>
              Clear filters
            </Button>
          )}
        </Stack>
        <Box sx={{ display: { xs: 'none', md: 'block' }, flexShrink: 0 }}>
          <SortSelect search={search} onChange={onChange} />
        </Box>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gap: 6,
          gridTemplateColumns: { xs: '1fr', md: `${filterWidth}px minmax(0, 1fr)` },
          alignItems: 'start',
        }}
      >
        <Filters search={search} result={result} onChange={onChange} />
        <Stack spacing={4}>{content()}</Stack>
      </Box>
    </Stack>
  );
}

export function SearchPage() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = searchStateOf(search);
  const go = (next: SearchState) => navigate(searchPath(next));

  return (
    <Stack spacing={6}>
      <SearchField
        label="Search resources on OME"
        query={state.query}
        onSearch={(query) => go({ ...state, query, page: 1 })}
      />
      <PageHeader title="Search" description="Resources from every channel on the exchange." />
      <SearchResults search={state} onChange={go} />
    </Stack>
  );
}
