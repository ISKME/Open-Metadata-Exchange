import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { loadErrorMessage } from '@/api';
import {
  ChannelLogo,
  ChannelMeta,
  displayName,
  libraryCrumb,
  NodeLibraryNote,
  useChannelLookup,
  useIsNodeChannel,
  type Channel,
} from '@/entities/channel';
import { searchStatus, sortOptions, useResources } from '@/entities/resource';
import { SubscribeButton } from '@/features/SubscribeChannel';
import { channelPath, channelSearchStateOf, routes, type ChannelSearchState } from '@/shared/config/routes';
import { useDebouncedValue, capitalized } from '@/shared/lib';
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
  Pagination,
  SelectField,
  withValue,
} from '@/shared/ui';
import { NoResources, ResourceList } from '@/widgets/ResourceList';

const ALL_SUBJECTS = '';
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
      ...(result?.subjects ?? []).map(({ name }) => ({ value: name, label: capitalized(name) })),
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
          <ResourceList result={result} titleAs="h3" withChannel={false} withSave={!nodeChannel} />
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

function channelParents(channel: Channel | undefined) {
  const explore = { label: 'Explore', to: routes.explore };
  const library = libraryCrumb(channel);
  return library ? [explore, library] : [explore];
}

export function ChannelPage() {
  const { channel: slug = '' } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = channelSearchStateOf(search);
  const { lookup, refetch } = useChannelLookup((channels) => channels.find((known) => known.slug === slug) ?? null);
  const channel = lookup.kind === 'found' ? lookup.found : undefined;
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
      <ChannelResources slug={slug} search={state} onChange={onChange} />
    </Stack>
  );
}
