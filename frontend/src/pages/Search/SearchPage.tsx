import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { loadErrorMessage } from '@/api';
import { searchStatus, sortOptions, useResources, type SearchResult } from '@/entities/resource';
import { fromSearchState, routes, searchPath, searchStateOf, type SearchState } from '@/shared/config/routes';
import { filterWidth, iconSize, targetSize } from '@/shared/theme/tokens';
import {
  ActiveFilter,
  AppLink,
  Button,
  ErrorState,
  FilterGroup,
  FilterPanel,
  PageHeader,
  Pagination,
  SearchField,
  SelectField,
  panelSx,
} from '@/shared/ui';
import { NoResources, ResourceList } from '@/widgets/ResourceList';
import { activeFilterCount, activeFilters, channelOptions, subjectOptions, withoutFilters } from './searchFilters';

interface SearchControlsProps {
  search: SearchState;
  result: SearchResult | undefined;
  onChange: (next: SearchState) => void;
}

const SORT_WIDTH = 240;

function SortSelect({
  search,
  onChange,
  labelBeside,
}: Omit<SearchControlsProps, 'result'> & { labelBeside?: boolean }) {
  return (
    <SelectField
      label="Sort"
      labelBeside={labelBeside}
      value={search.sort}
      options={sortOptions}
      onChange={(sort) => onChange({ ...search, sort, page: 1 })}
    />
  );
}

function Filters({ search, result, onChange }: SearchControlsProps) {
  return (
    <FilterPanel activeCount={activeFilterCount(search)}>
      <Stack spacing={5} useFlexGap sx={panelSx}>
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

function SearchResults({
  search,
  onChange,
  searchField,
}: Omit<SearchControlsProps, 'result'> & { searchField: ReactNode }) {
  const { data: result, isPending, isPlaceholderData, isError, error, refetch } = useResources(search);
  const retry = () => void refetch();
  const searching = isPending || isPlaceholderData;
  const statusRef = useRef<HTMLParagraphElement>(null);
  const active = activeFilters(search, result);

  const focusStatus = () => statusRef.current?.focus();

  function change(next: SearchState) {
    onChange(next);
    focusStatus();
  }

  function noResultsHelp() {
    const filtered = activeFilterCount(search) > 0;
    return {
      hint: filtered ? 'Try other words, or search without the filters.' : 'Try other words, or explore the channels.',
      action: (
        <>
          {filtered && (
            <Button variant="secondary" onClick={() => change(withoutFilters(search))}>
              Search without filters
            </Button>
          )}
          <AppLink to={routes.explore}>Explore channels</AppLink>
        </>
      ),
    };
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
          <NoResources
            page={search.page}
            pageCount={result.pageCount}
            pathOf={(page) => searchPath({ ...search, page })}
            {...noResultsHelp()}
          />
        ) : (
          <ResourceList result={result} linkState={fromSearchState(search)} />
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
    <Box
      sx={{
        display: 'grid',
        columnGap: 6,
        rowGap: 5,
        alignItems: 'start',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `${filterWidth}px minmax(0, 1fr)` },
        gridTemplateAreas: { xs: '"field" "filters" "results"', md: '"filters field" "filters results"' },
        gridTemplateRows: { md: 'auto 1fr' },
      }}
    >
      <Box sx={{ gridArea: 'field' }}>{searchField}</Box>
      <Box sx={{ gridArea: 'filters' }}>
        <Filters search={search} result={result} onChange={onChange} />
      </Box>
      <Stack spacing={4} sx={{ gridArea: 'results' }}>
        <Stack
          direction="row"
          spacing={4}
          sx={{ justifyContent: 'space-between', alignItems: 'center', minBlockSize: targetSize }}
        >
          <Typography ref={statusRef} role="status" variant="subtitle1" component="p" tabIndex={-1}>
            {searchStatus({ query: search.query, result, searching })}
          </Typography>
          <Box sx={{ display: { xs: 'none', md: 'block' }, flexShrink: 0, minInlineSize: SORT_WIDTH }}>
            <SortSelect search={search} onChange={onChange} labelBeside />
          </Box>
        </Stack>
        {active.length > 0 && (
          <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
            {active.map((filter) => (
              <ActiveFilter key={filter.key} label={filter.label} onRemove={() => change(filter.without)} />
            ))}
            <Button variant="ghost" onClick={() => change(withoutFilters(search))}>
              Clear filters
            </Button>
          </Stack>
        )}
        {content()}
      </Stack>
    </Box>
  );
}

export function SearchPage() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = searchStateOf(search);
  const go = (next: SearchState) => navigate(searchPath(next));

  return (
    <Stack spacing={6}>
      <PageHeader title="Search" description="Resources from every channel on the exchange." />
      <SearchResults
        search={state}
        onChange={go}
        searchField={
          <SearchField
            label="Search resources on OME"
            query={state.query}
            onSearch={(query) => go({ ...state, query, page: 1 })}
          />
        }
      />
    </Stack>
  );
}
