import type { ApiClient, RequestOptions, Schemas } from '@/api';
import { resourceListOf, type FetchedResources } from '../model/resource';

export async function fetchResourceList(
  client: ApiClient,
  url: string,
  options: RequestOptions,
): Promise<FetchedResources> {
  const { data } = await client.get<Schemas['ChannelResourcesResponse']>(url, options);
  return resourceListOf(data);
}
