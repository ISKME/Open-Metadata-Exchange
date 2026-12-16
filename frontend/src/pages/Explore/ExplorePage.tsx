import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { channelCount, useChannels, type Channel } from '@/entities/channel';
import { pageSuffix } from '@/shared/lib';
import {
  Button,
  EmptyState,
  FilterField,
  FilterPanel,
  PageHeader,
  Pagination,
  SelectField,
  withValue,
} from '@/shared/ui';
import { ChannelRows, ChannelsLoader } from '@/widgets/ChannelList';
import {
  ALL,
  activeFilterCount,
  CHANNELS_PER_PAGE,
  explorePath,
  exploreStateOf,
  libraryOptions,
  onPage,
  pageCountOf,
  shownChannels,
  sortOptions,
  subjectOptions,
  type ExploreState,
} from './exploreState';

interface ExploreProps {
  channels: Channel[];
  state: ExploreState;
  onChange: (change: Partial<ExploreState>, options?: { replace: boolean }) => void;
}

function ExploreFilters({ channels, state, onChange }: ExploreProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 4,
        gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 2fr) minmax(0, 3fr)' },
        alignItems: 'end',
      }}
    >
      <FilterField
        label="Filter channels"
        placeholder="Channel or library name"
        value={state.text}
        // While typing, Back goes to the page before Explore and not to each letter
        onChange={(text) => onChange({ text }, { replace: true })}
      />
      <FilterPanel activeCount={activeFilterCount(state)}>
        <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' } }}>
          <SelectField
            label="Library"
            value={state.library}
            options={withValue(libraryOptions(channels), state.library)}
            onChange={(library) => onChange({ library })}
          />
          <SelectField
            label="Subject"
            value={state.subject}
            options={withValue(subjectOptions(channels), state.subject)}
            onChange={(subject) => onChange({ subject })}
          />
          <SelectField label="Sort" value={state.sort} options={sortOptions} onChange={(sort) => onChange({ sort })} />
        </Box>
      </FilterPanel>
    </Box>
  );
}

function ExploreChannels({ channels, state, onChange }: ExploreProps) {
  const shown = shownChannels(channels, state);
  const { items, page } = onPage(shown, state.page);
  const pageCount = pageCountOf(shown.length);
  const filtered = Boolean(state.text || state.library || state.subject);
  const statusRef = useRef<HTMLElement>(null);

  return (
    <Stack spacing={4}>
      <Typography ref={statusRef} role="status" variant="body2" color="text.secondary" tabIndex={-1}>
        {channelCount(shown.length)}
        {pageSuffix(page, pageCount)}
      </Typography>
      {items.length > 0 ? (
        <ChannelRows channels={items} withLibrary />
      ) : (
        <EmptyState
          title="No channels match these filters"
          message="Try other words, or clear the filters."
          action={
            filtered && (
              <Button variant="secondary" onClick={() => onChange({ text: '', library: ALL, subject: ALL })}>
                Clear filters
              </Button>
            )
          }
        />
      )}
      <Pagination
        label="Pages of channels"
        page={page}
        pageCount={pageCount}
        pathOf={(target) => explorePath({ ...state, page: target })}
        onNavigate={() => statusRef.current?.focus()}
      />
    </Stack>
  );
}

export function ExplorePage() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const state = exploreStateOf(search);
  const { data: channels = [] } = useChannels();
  const onChange: ExploreProps['onChange'] = (change, options) =>
    navigate(explorePath({ ...state, page: 1, ...change }), options);

  return (
    <Stack spacing={6}>
      <PageHeader
        title="Explore channels"
        description="Every channel on the exchange. A channel is one library’s feed of resources."
      />
      <Stack spacing={4}>
        <ExploreFilters channels={channels} state={state} onChange={onChange} />
        <ChannelsLoader loadingRows={CHANNELS_PER_PAGE}>
          {(loaded) => <ExploreChannels channels={loaded} state={state} onChange={onChange} />}
        </ChannelsLoader>
      </Stack>
    </Stack>
  );
}
