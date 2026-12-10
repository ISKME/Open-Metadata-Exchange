import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { queryKeys, retryUnlessNoDatabase, useApiClient } from '@/api';
import { fetchResourceList } from '@/entities/resource';

export function useSavedResources(page: number, perPage: number) {
  const client = useApiClient();
  return useQuery({
    queryKey: [...queryKeys.saved, page, perPage],
    queryFn: ({ signal }) =>
      fetchResourceList(client, '/api/imls/v2/resources/saved', { params: { page, per_page: perPage }, signal }),
    placeholderData: keepPreviousData,
    retry: retryUnlessNoDatabase,
  });
}
