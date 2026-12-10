import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useResources } from '@/entities/resource';
import { myLibraryPath, routes, searchPath, searchStateOf } from '@/shared/config/routes';
import {
  AppLink,
  LoadingRows,
  PageHeader,
  QueryStates,
  RowList,
  SearchField,
  TaskLink,
  type EmptyStateProps,
} from '@/shared/ui';
import { ChannelRows, ChannelsLoader } from '@/widgets/ChannelList';
import { ResourceList } from '@/widgets/ResourceList';
import { getStarted } from './getStarted';
import { SubscribedResources } from './SubscribedResources';

const NEW_RESOURCES = 3;
const SUBSCRIBED_RESOURCES = 3;
const CHANNELS = 3;
const NEW_SEARCH = searchStateOf('');
const NO_NEW_RESOURCES: EmptyStateProps = {
  title: 'No resources yet',
  message: 'When a library shares a resource, it shows up here.',
};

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
  const query = useResources(NEW_SEARCH, NEW_RESOURCES);
  return (
    <Stack spacing={4}>
      <QueryStates
        query={query}
        onRetry={() => void query.refetch()}
        loading={<LoadingRows title="Loading the newest resources…" rows={NEW_RESOURCES} lines={3} />}
        failedTitle="The newest resources could not be loaded"
        empty={(result) => (result.resources.length === 0 ? NO_NEW_RESOURCES : null)}
      >
        {(result) => <ResourceList result={result} titleAs="h3" />}
      </QueryStates>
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
