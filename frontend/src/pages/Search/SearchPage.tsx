import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { loadErrorMessage } from '@/api';
import { searchStatus, useResources } from '@/entities/resource';
import { searchPath, searchStateOf, type SearchState } from '@/shared/config/routes';
import { filterWidth, iconSize, targetSize } from '@/shared/theme/tokens';
import { Button, EmptyState, ErrorState, PageHeader, SearchField } from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';
import { ChannelFilter } from './ChannelFilter';

interface SearchResultsProps {
  search: SearchState;
  onChange: (next: SearchState) => void;
}

function SearchResults({ search, onChange }: SearchResultsProps) {
  const { data: result, isPending, isPlaceholderData, isError, error, refetch } = useResources(search);
  const retry = () => void refetch();
  const searching = isPending || isPlaceholderData;
  const statusRef = useRef<HTMLElement>(null);

  function clearFilters() {
    onChange({ ...search, channels: [] });
    statusRef.current?.focus();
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
          <EmptyState title="No resources found" message="Try other words, or clear the filters." />
        ) : (
          <ResourceList result={result} />
        )}
      </>
    );
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 6,
        gridTemplateColumns: { xs: '1fr', md: `${filterWidth}px minmax(0, 1fr)` },
        alignItems: 'start',
      }}
    >
      {result && (
        <ChannelFilter
          channels={result.channels}
          selected={search.channels}
          onChange={(channels) => onChange({ ...search, channels })}
        />
      )}
      <Stack spacing={4} sx={{ gridColumn: { md: 2 } }}>
        <Stack direction="row" spacing={4} sx={{ alignItems: 'center', flexWrap: 'wrap', minBlockSize: targetSize }}>
          <Typography ref={statusRef} role="status" variant="body2" tabIndex={-1}>
            {searchStatus({ query: search.query, result, searching })}
          </Typography>
          {search.channels.length > 0 && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </Stack>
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
      <PageHeader title="Search" />
      <SearchField label="Search resources on OME" query={state.query} onSearch={(query) => go({ ...state, query })} />
      <SearchResults search={state} onChange={go} />
    </Stack>
  );
}
