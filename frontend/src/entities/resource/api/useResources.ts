import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { queryKeys, useApiClient } from '@/api';
import type { SearchState } from '@/shared/config/routes';
import { searchRequest } from '../model/resource';
import { fetchResourceList } from './fetchResourceList';

export function useResources(search: SearchState, perPage?: number) {
  const client = useApiClient();
  return useQuery({
    queryKey: [...queryKeys.resources, search, perPage],
    queryFn: async ({ signal }) => {
      const { url, params } = searchRequest(search, perPage);
      const { result } = await fetchResourceList(client, url, { params, signal });
      return result;
    },
    placeholderData: keepPreviousData,
  });
}
