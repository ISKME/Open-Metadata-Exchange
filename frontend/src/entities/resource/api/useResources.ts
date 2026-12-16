import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useApiClient, type Schemas } from '@/api';
import type { SearchState } from '@/shared/config/routes';
import { searchRequest, searchResultOf } from '../model/resource';

export function useResources(search: SearchState, perPage?: number) {
  const client = useApiClient();
  return useQuery({
    queryKey: ['resources', search.query, search.channels, perPage],
    queryFn: async ({ signal }) => {
      const { url, params } = searchRequest(search, perPage);
      const { data } = await client.get<Schemas['ChannelResourcesResponse']>(url, { params, signal });
      return searchResultOf(data);
    },
    placeholderData: keepPreviousData,
  });
}
