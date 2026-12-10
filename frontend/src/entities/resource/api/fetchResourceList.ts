import type { ApiClient, RequestOptions, Schemas } from '@/api';
import { resourceListOf, type ResourceList } from '../model/resource';

export async function fetchResourceList(
  client: ApiClient,
  url: string,
  options: RequestOptions,
): Promise<ResourceList> {
  const { data } = await client.get<Schemas['ChannelResourcesResponse']>(url, options);
  return resourceListOf(data);
}
