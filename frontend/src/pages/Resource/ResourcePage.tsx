import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { loadErrorMessage } from '@/api';
import {
  ChannelLogo,
  displayName,
  libraryCrumb,
  NodeLibraryLabel,
  useChannels,
  useIsNodeChannel,
  type Channel,
} from '@/entities/channel';
import { resourceIdOf, resourcePath, useResourceDetail, type ResourceDetail } from '@/entities/resource';
import { SaveButton } from '@/features/SaveResource';
import { channelPath, fromSearchOf, routes } from '@/shared/config/routes';
import {
  AppLink,
  Breadcrumbs,
  DetailList,
  EmptyState,
  EntityHeader,
  EntityHeaderSkeleton,
  ErrorState,
  ExternalButtonLink,
  ExternalLink,
  panelSx,
  type Detail,
} from '@/shared/ui';
import { publishedLine, textDetails, updatesText } from './resourceDetails';
import { resourceStateOf } from './resourceState';

const UNKNOWN_CHANNEL = 'Channel';
// Not a comma: authors come as "Last, First"
const VALUE_SEPARATOR = ' · ';

function details(resource: ResourceDetail, channelName: string): Detail[] {
  const words = textDetails(resource).map(({ term, values }) => ({ term, value: values.join(VALUE_SEPARATOR) }));
  const channel = { term: 'Channel', value: <AppLink to={channelPath(resource.channel)}>{channelName}</AppLink> };
  const { licence } = resource;
  if (!licence) return [...words, channel];
  const licenceValue = licence.url ? <ExternalLink href={licence.url}>{licence.name}</ExternalLink> : licence.name;
  return [...words, channel, { term: 'Licence', value: licenceValue }];
}

function ResourceActions({ resource, nodeChannel }: { resource: ResourceDetail; nodeChannel: boolean }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ alignItems: 'flex-start' }}>
      {!nodeChannel && <SaveButton resource={resource} />}
      {resource.sourceUrl && <ExternalButtonLink href={resource.sourceUrl}>View resource</ExternalButtonLink>}
    </Stack>
  );
}

function AboutResource({ resource, channelName }: { resource: ResourceDetail; channelName: string }) {
  const headingId = useId();
  return (
    <Stack component="section" spacing={4} aria-labelledby={headingId} sx={panelSx}>
      <Typography variant="h2" id={headingId}>
        About this resource
      </Typography>
      {resource.abstract && <Typography variant="body1">{resource.abstract}</Typography>}
      <DetailList details={details(resource, channelName)} />
    </Stack>
  );
}

function ResourceUpdates({ resource }: { resource: ResourceDetail }) {
  const headingId = useId();
  const noChanges = updatesText(resource);
  return (
    <Stack component="section" spacing={2} aria-labelledby={headingId} sx={{ ...panelSx, alignSelf: 'start' }}>
      <Typography variant="h3" component="h2" id={headingId}>
        Updates
      </Typography>
      {noChanges ? (
        <Typography variant="body2" color="text.secondary">
          {noChanges}
        </Typography>
      ) : (
        <Box component="ul" sx={{ margin: 0, paddingInlineStart: 5 }}>
          {resource.history.map((change) => (
            <Typography component="li" variant="body2" key={change}>
              {change}
            </Typography>
          ))}
        </Box>
      )}
    </Stack>
  );
}

function ResourceView({ resource, channel }: { resource: ResourceDetail; channel: Channel | undefined }) {
  const channelName = channel ? displayName(channel) : UNKNOWN_CHANNEL;
  const nodeChannel = useIsNodeChannel(resource.channel);
  return (
    <>
      <EntityHeader
        kind={channelName}
        title={resource.title}
        meta={
          nodeChannel ? (
            <>
              {publishedLine(resource)}
              {VALUE_SEPARATOR}
              <NodeLibraryLabel />
            </>
          ) : (
            publishedLine(resource)
          )
        }
        tile={<ChannelLogo channel={channel ?? { slug: resource.channel, logo: resource.channelLogo }} size="lg" />}
        action={<ResourceActions resource={resource} nodeChannel={nodeChannel} />}
      />
      <Box
        sx={{
          display: 'grid',
          gap: 5,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 2fr) minmax(0, 1fr)' },
        }}
      >
        <AboutResource resource={resource} channelName={channelName} />
        <ResourceUpdates resource={resource} />
      </Box>
    </>
  );
}

function firstCrumb(locationState: unknown) {
  const fromSearch = fromSearchOf(locationState);
  return fromSearch ? { label: 'Search results', to: fromSearch } : { label: 'Explore', to: routes.explore };
}

export function ResourcePage() {
  const { channel: slug = '', id: segment = '' } = useParams();
  const { pathname, search, hash, state: locationState } = useLocation();
  const id = resourceIdOf(segment);
  const { data, isPending, error, refetch } = useResourceDetail(slug, id);
  const state = resourceStateOf(id, { data, isPending, error });
  const { data: channels } = useChannels();
  const channel = channels?.find((known) => known.slug === slug);
  const library = libraryCrumb(channel);
  const otherResources = channel
    ? `See the other resources of ${displayName(channel)}`
    : 'See the other resources of this channel';

  function content() {
    if (state.kind === 'loaded') return <ResourceView resource={state.resource} channel={channel} />;
    if (state.kind === 'missing') {
      return (
        <EmptyState
          titleAs="h1"
          title="This resource is not on this node"
          message="It may have been removed from its channel, or the link may be wrong."
          action={<AppLink to={channelPath(slug)}>{otherResources}</AppLink>}
        />
      );
    }
    if (state.kind === 'loading') return <EntityHeaderSkeleton kind="Resource" />;
    return (
      <ErrorState
        titleAs="h1"
        title="The resource could not be loaded"
        message={loadErrorMessage(state.error)}
        onRetry={() => void refetch()}
      />
    );
  }

  // From the channel of the URL: INN numbers a card in each of its groups, so the number belongs to this channel
  const canonical = data && resourcePath({ channel: slug, id: data.id, title: data.title });
  if (canonical && canonical !== pathname) {
    return <Navigate to={{ pathname: canonical, search, hash }} state={locationState} replace />;
  }

  return (
    <Stack spacing={5}>
      <Breadcrumbs
        parents={[
          firstCrumb(locationState),
          ...(library ? [library] : []),
          { label: channel ? displayName(channel) : UNKNOWN_CHANNEL, to: channelPath(slug) },
        ]}
        current={data?.title ?? 'Resource'}
      />
      {content()}
    </Stack>
  );
}
