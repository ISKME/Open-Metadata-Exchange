import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { loadErrorMessage } from '@/api';
import { ChannelLogo, channelMeta, displayName, useChannels, type Channel } from '@/entities/channel';
import { searchStatus, sortOptions, useResources } from '@/entities/resource';
import { SubscribeButton } from '@/features/SubscribeChannel';
import { channelPath, channelSearchStateOf, routes, type ChannelSearchState } from '@/shared/config/routes';
import { useDebouncedValue } from '@/shared/lib';
import {
  AppLink,
  Breadcrumbs,
  EmptyState,
  EntityHeader,
  ErrorState,
  FilterField,
  FilterPanel,
  LoadingRows,
  Pagination,
  SelectField,
  withValue,
} from '@/shared/ui';
import { NoResources, ResourceList } from '@/widgets/ResourceList';
import { lookUpChannel } from './channelLookup';

const ALL_SUBJECTS = '';
const LOADING_ROWS = 3;
const HEADER_HEIGHT = 128;
// Each search reads the newest cards of every channel on the node, even with one channel
// selected, so the filter waits for the typing to stop
const FILTER_DELAY_MS = 300;

interface ChannelResourcesProps {
  slug: string;
  search: ChannelSearchState;
  onChange: (change: Partial<ChannelSearchState>, options?: { replace: boolean }) => void;
}

function ChannelResources({ slug, search, onChange }: ChannelResourcesProps) {
  const headingId = useId();
  const statusRef = useRef<HTMLElement>(null);
  const query = useDebouncedValue(search.query, FILTER_DELAY_MS);
  const pathOf = (page: number) => channelPath(slug, { ...search, page });
  const {
    data: result,
    isPending,
    isPlaceholderData,
    isError,
    error,
    refetch,
  } = useResources({
    ...search,
    query,
    channels: [slug],
  });
  const retry = () => void refetch();
  const filtering = Boolean(query) || search.subjects.length > 0;
  const subject = search.subjects[0] ?? ALL_SUBJECTS;
  const subjectOptions = withValue(
    [
      { value: ALL_SUBJECTS, label: 'All subjects' },
      ...(result?.subjects ?? []).map(({ name }) => ({ value: name, label: name })),
    ],
    subject,
  );

  function content() {
    if (isPending) return <LoadingRows title="Loading the resources…" rows={LOADING_ROWS} lines={3} />;
    if (!result) {
      return <ErrorState title="The resources could not be loaded" message={loadErrorMessage(error)} onRetry={retry} />;
    }
    return (
      <>
        {isError && (
          <ErrorState title="The list could not be refreshed" message={loadErrorMessage(error)} onRetry={retry} />
        )}
        {result.resources.length === 0 ? (
          <NoResources
            page={search.page}
            pageCount={result.pageCount}
            pathOf={pathOf}
            {...(filtering
              ? { hint: 'Try other words, or another subject.' }
              : { title: 'This channel has no resources yet' })}
          />
        ) : (
          <ResourceList result={result} titleAs="h3" withChannel={false} />
        )}
        <Pagination
          label="Pages of resources"
          page={search.page}
          pageCount={result.pageCount}
          pathOf={pathOf}
          onNavigate={() => statusRef.current?.focus()}
        />
      </>
    );
  }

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
        <FilterPanel activeCount={search.subjects.length}>
          <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}>
            <SelectField
              label="Subject"
              value={subject}
              options={subjectOptions}
              onChange={(value) => onChange({ subjects: value ? [value] : [] })}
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
        <Typography ref={statusRef} role="status" variant="body2" color="text.secondary" tabIndex={-1}>
          {searchStatus({ query, result, searching: isPending || isPlaceholderData })}
        </Typography>
        {content()}
      </Stack>
    </Stack>
  );
}

function ChannelHeaderSkeleton() {
  return (
    <div>
      <Typography variant="h1" sx={visuallyHidden}>
        Channel
      </Typography>
      <Skeleton variant="rounded" height={HEADER_HEIGHT} aria-hidden />
    </div>
  );
}

function ChannelHeader({ channel }: { channel: Channel }) {
  return (
    <EntityHeader
      kind="Channel"
      title={displayName(channel)}
      meta={channelMeta(channel, { withLibrary: true })}
      tile={<ChannelLogo channel={channel} size="lg" />}
      action={<SubscribeButton channel={channel} />}
    />
  );
}

export function ChannelPage() {
  const { channel: slug = '' } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = channelSearchStateOf(search);
  const { data: channels, dataUpdatedAt, isFetching, isError, error, refetch } = useChannels();
  const [openedAt] = useState(Date.now);
  const isFresh = dataUpdatedAt >= openedAt;
  const lookup = lookUpChannel(channels, slug, { isFetching, isError, error, isFresh });
  const mayBeNewer = lookup.kind === 'loading' && !isFetching && !isError && Boolean(channels);
  useEffect(() => {
    if (mayBeNewer) void refetch();
  }, [mayBeNewer, refetch]);
  const channel = lookup.kind === 'found' ? lookup.channel : undefined;
  const onChange: ChannelResourcesProps['onChange'] = (change, options) =>
    navigate(channelPath(slug, { ...state, page: 1, ...change }), options);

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
      <Breadcrumbs
        parents={[{ label: 'Explore', to: routes.explore }]}
        current={channel ? displayName(channel) : 'Channel'}
      />
      {channel && <ChannelHeader channel={channel} />}
      {lookup.kind === 'loading' && <ChannelHeaderSkeleton />}
      {lookup.kind === 'failed' && (
        <ErrorState
          titleAs="h1"
          title="The channel could not be loaded"
          message={loadErrorMessage(lookup.error)}
          onRetry={() => void refetch()}
        />
      )}
      <ChannelResources slug={slug} search={state} onChange={onChange} />
    </Stack>
  );
}
