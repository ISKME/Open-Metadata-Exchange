import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import { useEffect, useId } from 'react';
import { Navigate, useParams } from 'react-router';
import { loadErrorMessage } from '@/api';
import {
  displayName,
  hasLibrary,
  resourceCount,
  useChannels,
  useNodeLibrary,
  type Channel,
  type NodeLibrary,
} from '@/entities/channel';
import { useResources } from '@/entities/resource';
import {
  channelPath,
  libraryPath,
  LIBRARY_SECTIONS,
  MY_LIBRARY_START,
  myLibraryPath,
  routes,
  type LibrarySection,
} from '@/shared/config/routes';
import { AppLink, EmptyState, ErrorState, LoadingRows, PageHeader, TabLinks } from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';
import { librarySectionOf, sectionLabel } from './librarySections';

const SHARED_ROWS = 10;
const LOADING_ROWS = 3;

function SavedSection() {
  return (
    <EmptyState
      title="Your saved resources will show here"
      message="This node does not keep a list of what it saved yet. That comes in a next version of OME. Until then, Saved on a resource links to its item in your library."
      action={<AppLink to={routes.search}>Search for resources</AppLink>}
    />
  );
}

function SubscribedSection() {
  return (
    <EmptyState
      title="No subscriptions yet"
      message="Subscribing to a channel comes in a next version of OME. Until then, Explore shows every channel and its newest resources."
      action={<AppLink to={routes.explore}>Explore channels</AppLink>}
    />
  );
}

function SharedSection({ library }: { library: NodeLibrary }) {
  const {
    data: result,
    isPending,
    error,
    refetch,
  } = useResources({ query: '', channels: [library.channel], subjects: [], sort: 'newest', page: 1 }, SHARED_ROWS);
  const { data: channels } = useChannels();

  if (isPending) return <SharedLoading />;
  if (!result) return <SharedError error={error} onRetry={() => void refetch()} />;
  const searched = result.channels.find(({ slug }) => slug === library.channel);
  if (!searched) return <MissingChannel library={library} />;
  const channelName = displayName(searched);
  const nodeChannel = channels?.find(({ slug }) => slug === library.channel);
  if (result.resources.length === 0) {
    return (
      <EmptyState
        title="Your library shares nothing yet"
        message={`What ${library.name} publishes in ${channelName} shows here.`}
        action={libraryPageLink(nodeChannel)}
      />
    );
  }
  const total = nodeChannel?.numCollections;
  return (
    <Stack spacing={4}>
      {total !== undefined && (
        <Typography variant="body2" color="text.secondary">
          {resourceCount(total)} shared in {channelName}
        </Typography>
      )}
      <ResourceList result={result} titleAs="h3" withChannel={false} withSave={false} />
      <AppLink to={channelPath(library.channel)}>See every resource in {channelName}</AppLink>
      {libraryPageLink(nodeChannel)}
    </Stack>
  );
}

function libraryPageLink(channel: Channel | undefined) {
  if (!channel || !hasLibrary(channel)) return undefined;
  return <AppLink to={libraryPath(channel.library)}>See the library page of {channel.library}</AppLink>;
}

function MissingChannel({ library }: { library: NodeLibrary }) {
  useEffect(() => {
    console.error(`The channel of ${library.name}, ${library.channel}, is not on this node`);
  }, [library]);
  return (
    <ErrorState
      title="The channel of your library is not on this node"
      message={`${library.name} shares in ${library.channel}, which this node does not have. Ask the administrator of the node to create it.`}
    />
  );
}

function SharedLoading() {
  return <LoadingRows title="Loading what your library shares…" rows={LOADING_ROWS} lines={2} />;
}

function SharedError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <ErrorState
      title="What your library shares could not be loaded"
      message={loadErrorMessage(error)}
      onRetry={onRetry}
    />
  );
}

function SharedSectionLoader() {
  const { data: library, isPending, error, refetch } = useNodeLibrary();
  if (isPending) return <SharedLoading />;
  if (!library) return <SharedError error={error} onRetry={() => void refetch()} />;
  return <SharedSection library={library} />;
}

function SectionContent({ section }: { section: LibrarySection }) {
  switch (section) {
    case 'saved':
      return <SavedSection />;
    case 'subscribed':
      return <SubscribedSection />;
    case 'shared':
      return <SharedSectionLoader />;
    default: {
      const unhandled: never = section;
      return unhandled;
    }
  }
}

function MyLibrarySection({ section }: { section: LibrarySection }) {
  const { data: library } = useNodeLibrary();
  const panelId = useId();
  const links = LIBRARY_SECTIONS.map((key) => ({
    key,
    label: sectionLabel(key, library?.name),
    to: myLibraryPath(key),
  }));
  const owner = library?.name ?? 'your library';

  return (
    <Stack spacing={5}>
      <PageHeader
        title="My Library"
        description={`What ${owner} saved from OME, the channels it follows and what it shares.`}
      />
      <TabLinks label="My Library" links={links} active={section} />
      <Stack component="section" aria-labelledby={panelId} spacing={4}>
        <Typography variant="h2" id={panelId} sx={visuallyHidden}>
          {sectionLabel(section, library?.name)}
        </Typography>
        <SectionContent section={section} />
      </Stack>
    </Stack>
  );
}

export function MyLibraryPage() {
  const { section: segment } = useParams();
  if (segment === undefined) return <Navigate to={myLibraryPath(MY_LIBRARY_START)} replace />;
  const section = librarySectionOf(segment);
  if (!section) {
    return (
      <EmptyState
        titleAs="h1"
        title="My Library has no such page"
        action={<AppLink to={myLibraryPath(MY_LIBRARY_START)}>Open My Library</AppLink>}
      />
    );
  }
  if (section !== segment) return <Navigate to={myLibraryPath(section)} replace />;
  return <MyLibrarySection section={section} />;
}
