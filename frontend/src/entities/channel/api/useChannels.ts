import { useQuery } from '@tanstack/react-query';
import { useApiClient, type Schemas } from '@/api';
import { channelsOf, nodeLibraryOf, type Channel, type NodeLibrary } from '../model/channel';

interface ExploreParts {
  channels: Channel[];
  library: NodeLibrary;
}

// One request for both hooks. The answer is checked in queryFn, not in select: an error thrown in
// select never reaches the query cache, so it would show but never be logged.
function useExploreSummary<Result>(select: (parts: ExploreParts) => Result) {
  const client = useApiClient();
  return useQuery({
    queryKey: ['explore-summary'],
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
