import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, useRef } from 'react';
import { useParams } from 'react-router';
import { loadErrorMessage } from '@/api';
import {
  ChannelLogo,
  ChannelMeta,
  displayName,
  channelParents,
  NodeLibraryNote,
  useChannelLookup,
  useIsNodeChannel,
  type Channel,
} from '@/entities/channel';
import { searchStatus, sortOptions, useResources } from '@/entities/resource';
import { SubscribeButton } from '@/features/SubscribeChannel';
import {
  channelPath,
  channelSearchOf,
  channelSearchStateOf,
  routes,
  type ChannelSearchState,
} from '@/shared/config/routes';
import { useDebouncedValue, useUrlState } from '@/shared/lib';
import {
  AppLink,
  Breadcrumbs,
  EmptyState,
  EntityHeader,
  EntityHeaderSkeleton,
  ErrorState,
  FilterField,
  FilterPanel,
  LoadingRows,
  SelectField,
  StatusLine,
} from '@/shared/ui';
import { ResourceResults } from '@/widgets/ResourceList';
import { ALL_SUBJECTS, isFiltering, noResultsOf, subjectOptionsOf } from './channelFilters';

const LOADING_ROWS = 3;
// Each search reads the newest cards of every channel on the node, even with one channel
// selected, so the filter waits for the typing to stop
const FILTER_DELAY_MS = 300;

interface ChannelResourcesProps {
  slug: string;
  search: ChannelSearchState;
  onChange: (change: Partial<ChannelSearchState>, options?: { replace: boolean }) => void;
}

function ChannelResources({ slug, search, onChange }: ChannelResourcesProps) {
  const nodeChannel = useIsNodeChannel(slug);
  const headingId = useId();
  const statusRef = useRef<HTMLParagraphElement>(null);
  const query = useDebouncedValue(search.query, FILTER_DELAY_MS);
  const pathOf = (page: number) => channelPath(slug, { ...search, page });
  const resources = useResources({ ...channelSearchOf(slug, search), query });
  const { data: result, isPending, isPlaceholderData } = resources;
  const subject = search.subject ?? ALL_SUBJECTS;

  return (
    <Stack spacing={5}>
      <Box
        sx={{
          display: 'grid',
          gap: 4,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(0, 2fr)' },
          alignItems: 'end',
        }}
      >
        <FilterField
          label="Filter this channel"
          placeholder="Title or description"
          value={search.query}
          onChange={(query) => onChange({ query }, { replace: true })}
        />
        <FilterPanel activeCount={search.subject === null ? 0 : 1}>
          <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}>
            <SelectField
              label="Subject"
              value={subject}
              options={subjectOptionsOf(result, subject)}
              onChange={(value) => onChange({ subject: value === ALL_SUBJECTS ? null : value })}
            />
            <SelectField
              label="Sort"
              value={search.sort}
              options={sortOptions}
              onChange={(sort) => onChange({ sort })}
            />
          </Box>
        </FilterPanel>
      </Box>
      <Stack component="section" spacing={3} aria-labelledby={headingId}>
        <Typography variant="h2" id={headingId}>
          Resources
        </Typography>
        <StatusLine ref={statusRef}>
          {searchStatus({ query, result, searching: isPending || isPlaceholderData })}
        </StatusLine>
        <ResourceResults
          query={resources}
          onRetry={() => void resources.refetch()}
          loading={<LoadingRows title="Loading the resources…" rows={LOADING_ROWS} lines={3} />}
          failedTitle="The resources could not be loaded"
          page={search.page}
          pathOf={pathOf}
          pagesLabel="Pages of resources"
          onNavigate={() => statusRef.current?.focus()}
          noResults={noResultsOf(isFiltering(query, search.subject))}
          list={{ titleAs: 'h3', withChannel: false, withSave: !nodeChannel }}
        />
      </Stack>
    </Stack>
  );
}

function ChannelHeader({ channel }: { channel: Channel }) {
  const nodeChannel = useIsNodeChannel(channel.slug);
  return (
    <>
      <EntityHeader
        kind="Channel"
        title={displayName(channel)}
        meta={<ChannelMeta channel={channel} withLibrary />}
        tile={<ChannelLogo channel={channel} size="lg" />}
        action={<SubscribeButton channel={channel} />}
      />
      {nodeChannel && <NodeLibraryNote>The library of this node shares its resources in this channel.</NodeLibraryNote>}
    </>
  );
}

export function ChannelPage() {
  const { channel: slug = '' } = useParams();
  const { state, update } = useUrlState(channelSearchStateOf, (next) => channelPath(slug, next));
  const { lookup, refetch } = useChannelLookup((channels) => channels.find((known) => known.slug === slug) ?? null);
  const channel = lookup.kind === 'found' ? lookup.found : undefined;

  if (lookup.kind === 'missing') {
    return (
      <EmptyState
        titleAs="h1"
        title="This channel is not on this node"
        message="It may have moved, or the link may be wrong."
        action={<AppLink to={routes.explore}>Explore every channel</AppLink>}
      />
    );
  }

  return (
    <Stack spacing={5}>
      <Breadcrumbs parents={channelParents(channel)} current={channel ? displayName(channel) : 'Channel'} />
      {channel && <ChannelHeader channel={channel} />}
      {lookup.kind === 'loading' && <EntityHeaderSkeleton kind="Channel" />}
      {lookup.kind === 'failed' && (
        <ErrorState
          titleAs="h1"
          title="The channel could not be loaded"
          message={loadErrorMessage(lookup.error)}
          onRetry={() => void refetch()}
        />
      )}
      <ChannelResources slug={slug} search={state} onChange={update} />
    </Stack>
  );
}
