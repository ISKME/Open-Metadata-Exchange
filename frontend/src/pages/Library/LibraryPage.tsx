import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId } from 'react';
import { Navigate, useParams } from 'react-router';
import { loadErrorMessage } from '@/api';
import { ChannelLogo, useChannelLookup, useNodeLibrary } from '@/entities/channel';
import { libraryPath, myLibraryPath, routes } from '@/shared/config/routes';
import { AppLink, Breadcrumbs, EmptyState, EntityHeader, EntityHeaderSkeleton, ErrorState } from '@/shared/ui';
import { ChannelRows } from '@/widgets/ChannelList';
import { findLibrary, isNodeLibrary, libraryMeta, type Library } from './library';

function LibraryView({ library }: { library: Library }) {
  const headingId = useId();
  const { data: nodeLibrary } = useNodeLibrary();
  return (
    <>
      <EntityHeader
        kind="Library"
        title={library.name}
        meta={libraryMeta(library)}
        tile={<ChannelLogo channel={library.channels[0]} size="lg" />}
      />
      {isNodeLibrary(library, nodeLibrary) && (
        <Typography variant="body1">
          This is the library of this node.{' '}
          <AppLink to={myLibraryPath('shared')}>See what it shares in My Library</AppLink>
        </Typography>
      )}
      <Stack component="section" spacing={4} aria-labelledby={headingId}>
        <Typography variant="h2" id={headingId}>
          Channels of this library
        </Typography>
        <ChannelRows channels={library.channels} titleAs="h3" />
      </Stack>
    </>
  );
}

export function LibraryPage() {
  const { name = '' } = useParams();
  const { lookup, refetch } = useChannelLookup((channels) => findLibrary(channels, name));
  const match = lookup.kind === 'found' ? lookup.found : null;

  if (match?.kind === 'moved') return <Navigate to={libraryPath(match.name)} replace />;

  function content() {
    if (match?.kind === 'found') return <LibraryView library={match.library} />;
    if (lookup.kind === 'missing') {
      return (
        <EmptyState
          titleAs="h1"
          title="This library is not on this node"
          message="It may share no channels here, or the link may be wrong."
          action={<AppLink to={routes.explore}>Explore every channel</AppLink>}
        />
      );
    }
    if (lookup.kind === 'failed') {
      return (
        <ErrorState
          titleAs="h1"
          title="The library could not be loaded"
          message={loadErrorMessage(lookup.error)}
          onRetry={() => void refetch()}
        />
      );
    }
    return <EntityHeaderSkeleton kind="Library" />;
  }

  return (
    <Stack spacing={5}>
      <Breadcrumbs
        parents={[{ label: 'Explore', to: routes.explore }]}
        current={match?.kind === 'found' ? match.library.name : 'Library'}
      />
      {content()}
    </Stack>
  );
}
