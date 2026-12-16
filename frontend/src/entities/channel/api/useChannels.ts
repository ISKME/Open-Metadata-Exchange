import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useApiClient, type Schemas } from '@/api';
import { channelsOf, nodeLibraryOf, withSubscribed, type Channel, type NodeLibrary } from '../model/channel';

interface ExploreParts {
  channels: Channel[];
  library: NodeLibrary;
}

const EXPLORE_KEY = ['explore-summary'];

// One request for both hooks. The answer is checked in queryFn, not in select: an error thrown in
// select never reaches the query cache, so it would show but never be logged.
function useExploreSummary<Result>(select: (parts: ExploreParts) => Result) {
  const client = useApiClient();
  return useQuery({
    queryKey: EXPLORE_KEY,
    queryFn: async ({ signal }): Promise<ExploreParts> => {
      const { data } = await client.get<Schemas['ExploreSummary']>('/api/imls/v2/explore-oer-exchange/', { signal });
      return { channels: channelsOf(data), library: nodeLibraryOf(data) };
    },
    select,
  });
}

const channelsPart = ({ channels }: ExploreParts) => channels;
const libraryPart = ({ library }: ExploreParts) => library;

export function useChannels() {
  return useExploreSummary(channelsPart);
}

export function useNodeLibrary() {
  return useExploreSummary(libraryPart);
}

export function refreshChannels(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: EXPLORE_KEY });
}

export function markSubscribed(queryClient: QueryClient, slug: string, subscribed: boolean): void {
  queryClient.setQueryData<ExploreParts>(
    EXPLORE_KEY,
    (parts) => parts && { ...parts, channels: withSubscribed(parts.channels, slug, subscribed) },
  );
  refreshChannels(queryClient);
}
