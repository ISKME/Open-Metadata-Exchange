import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { queryKeys, retryUnlessNoDatabase, useApiClient, type Schemas } from '@/api';
import { searchResultOf } from '@/entities/resource';

export function useSavedResources(page: number, perPage: number) {
  const client = useApiClient();
  return useQuery({
    queryKey: [...queryKeys.saved, page, perPage],
    queryFn: async ({ signal }) => {
      const { data } = await client.get<Schemas['ChannelResourcesResponse']>('/api/imls/v2/resources/saved', {
        params: { page, per_page: perPage },
        signal,
      });
      return { result: searchResultOf(data), notOnNode: data.resources.notOnNode ?? 0 };
    },
    placeholderData: keepPreviousData,
    retry: retryUnlessNoDatabase,
  });
}
