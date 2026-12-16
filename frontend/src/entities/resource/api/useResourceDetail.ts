import { useQuery } from '@tanstack/react-query';
import { useApiClient, type Schemas } from '@/api';
import { isResourceId, resourceDetailOf } from '../model/resourceDetail';

export function useResourceDetail(channel: string, id: string) {
  const client = useApiClient();
  return useQuery({
    queryKey: ['resource', channel, id],
    enabled: isResourceId(id),
    queryFn: async ({ signal }) => {
      const url = `/api/imls/v2/resources/${encodeURIComponent(channel)}/materials/${encodeURIComponent(id)}`;
      const { data } = await client.get<Schemas['ResourcePageResponse']>(url, { signal });
      return resourceDetailOf(data);
    },
  });
}
