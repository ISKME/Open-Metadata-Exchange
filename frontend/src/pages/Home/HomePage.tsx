import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { loadErrorMessage } from '@/api';
import { useResources } from '@/entities/resource';
import { myLibraryPath, routes, searchPath, searchStateOf } from '@/shared/config/routes';
import { AppLink, EmptyState, ErrorState, LoadingRows, PageHeader, RowList, SearchField, TaskLink } from '@/shared/ui';
import { ChannelRows, ChannelsLoader } from '@/widgets/ChannelList';
import { ResourceList } from '@/widgets/ResourceList';
import { getStarted } from './getStarted';
import { SubscribedResources } from './SubscribedResources';

const NEW_RESOURCES = 3;
const SUBSCRIBED_RESOURCES = 3;
const CHANNELS = 3;
const NEW_SEARCH = searchStateOf('');

interface HomeSectionProps {
  title: string;
  more?: { label: string; to: string };
  children: ReactNode;
}

function HomeSection({ title, more, children }: HomeSectionProps) {
  const headingId = useId();
  return (
    <Stack component="section" spacing={3} aria-labelledby={headingId}>
      <Stack
        direction="row"
        spacing={4}
        sx={{ justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap' }}
      >
        <Typography variant="h2" id={headingId}>
          {title}
        </Typography>
        {more && <AppLink to={more.to}>{more.label}</AppLink>}
      </Stack>
      {children}
    </Stack>
  );
}

function NewResources() {
  const { data: result, isPending, isError, error, refetch } = useResources(NEW_SEARCH, NEW_RESOURCES);
  const retry = () => void refetch();

  if (isPending) return <LoadingRows title="Loading the newest resources…" rows={NEW_RESOURCES} lines={3} />;
  if (!result) {
    return (
      <ErrorState title="The newest resources could not be loaded" message={loadErrorMessage(error)} onRetry={retry} />
    );
  }
  if (result.resources.length === 0) {
    return <EmptyState title="No resources yet" message="When a library shares a resource, it shows up here." />;
  }
  return (
    <Stack spacing={4}>
      {isError && (
        <ErrorState title="The list could not be refreshed" message={loadErrorMessage(error)} onRetry={retry} />
      )}
      <ResourceList result={result} titleAs="h3" />
    </Stack>
  );
}

export function HomePage() {
  const navigate = useNavigate();

  return (
    <Stack spacing={7}>
      <Stack spacing={5}>
        <PageHeader
          title="New in OME"
          description="The newest resources and channels shared by the libraries on this node. Add channels and resources to your library from the libraries that share metadata on the Open Metadata Exchange (OME)."
        />
        <SearchField label="Search resources on OME" onSearch={(query) => navigate(searchPath({ query }))} />
      </Stack>
      <HomeSection title="New resources" more={{ label: 'Search all resources', to: routes.search }}>
        <NewResources />
      </HomeSection>
      <HomeSection
        title="From your subscriptions"
        more={{ label: 'All subscriptions', to: myLibraryPath('subscribed') }}
      >
        <SubscribedResources rows={SUBSCRIBED_RESOURCES} />
      </HomeSection>
      <HomeSection title="Channels" more={{ label: 'All channels', to: routes.explore }}>
        <ChannelsLoader loadingRows={CHANNELS}>
          {(channels) => <ChannelRows channels={channels.slice(0, CHANNELS)} titleAs="h3" />}
        </ChannelsLoader>
      </HomeSection>
      <HomeSection title="Get started with OME">
        <RowList>
          {getStarted.map((task) => (
            <li key={task.title}>
              <TaskLink {...task} />
            </li>
          ))}
        </RowList>
      </HomeSection>
    </Stack>
  );
}
