import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect } from 'react';
import { resourceCount, useChannels, useNodeLibrary, type NodeLibrary } from '@/entities/channel';
import { useResources, type SearchResult } from '@/entities/resource';
import { channelPath, libraryPath, searchStateOf } from '@/shared/config/routes';
import { AppLink, bothQueries, EmptyState, ErrorState, LoadingRows, QueryStates } from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';
import { sharedViewOf } from './sharedView';

const SHARED_ROWS = 10;
const LOADING_ROWS = 3;

const SHARED_LOADING = <LoadingRows title="Loading what your library shares…" rows={LOADING_ROWS} lines={2} />;
const SHARED_FAILED = 'What your library shares could not be loaded';

function libraryPageLink(library: string | null) {
  if (library === null) return undefined;
  return <AppLink to={libraryPath(library)}>See the library page of {library}</AppLink>;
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

function SharedResources({ library, result }: { library: NodeLibrary; result: SearchResult }) {
  const { data: channels } = useChannels();
  const view = sharedViewOf(library, result, channels);
  switch (view.kind) {
    case 'missing':
      return <MissingChannel library={library} />;
    case 'empty':
      return (
        <EmptyState
          title="Your library shares nothing yet"
          message={`What ${library.name} publishes in ${view.channelName} shows here.`}
          action={libraryPageLink(view.libraryPage)}
        />
      );
    case 'listed':
      return (
        <Stack spacing={4}>
          {view.total !== null && (
            <Typography variant="body2" color="text.secondary">
              {resourceCount(view.total)} shared in {view.channelName}
            </Typography>
          )}
          <ResourceList result={result} titleAs="h3" withChannel={false} withSave={false} />
          <AppLink to={channelPath(library.channel)}>See every resource in {view.channelName}</AppLink>
          {libraryPageLink(view.libraryPage)}
        </Stack>
      );
    default: {
      const unhandled: never = view;
      return unhandled;
    }
  }
}

type LibraryQuery = ReturnType<typeof useNodeLibrary>;

function SharedOf({ library, libraryQuery }: { library: NodeLibrary; libraryQuery: LibraryQuery }) {
  const resources = useResources({ ...searchStateOf(''), channels: [library.channel] }, SHARED_ROWS);
  const retry = () => {
    void libraryQuery.refetch();
    void resources.refetch();
  };
  return (
    <QueryStates
      query={bothQueries(libraryQuery, resources)}
      onRetry={retry}
      loading={SHARED_LOADING}
      failedTitle={SHARED_FAILED}
    >
      {([, result]) => <SharedResources library={library} result={result} />}
    </QueryStates>
  );
}

export function SharedSection() {
  const libraryQuery = useNodeLibrary();
  const library = libraryQuery.data;
  if (library === undefined) {
    return (
      <QueryStates
        query={libraryQuery}
        onRetry={() => void libraryQuery.refetch()}
        loading={SHARED_LOADING}
        failedTitle={SHARED_FAILED}
      >
        {() => null}
      </QueryStates>
    );
  }
  return <SharedOf library={library} libraryQuery={libraryQuery} />;
}
