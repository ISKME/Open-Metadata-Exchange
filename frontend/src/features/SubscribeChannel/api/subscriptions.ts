import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys, retryUnlessNoDatabase, useApiClient, type Schemas } from '@/api';
import { markSubscribed, refreshChannels } from '@/entities/channel';
import { searchResultOf } from '@/entities/resource';
import { failureMessage, isGoneOnSubscribe, type SubscribeState } from '../model/subscribeState';
import type { Subscription } from '../model/subscription';

const MOST_PER_PAGE = 100;

function subscriptionUrl(slug: string, subscribe: boolean): string {
  const action = subscribe ? 'subscribe' : 'unsubscribe';
  return `/api/imls/v2/channels/${encodeURIComponent(slug)}/${action}`;
}

export function useSubscribe(slug: string) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (subscribe: boolean) => {
      await client.post<Schemas['SubscriptionState']>(subscriptionUrl(slug, subscribe));
      return subscribe;
    },
    onSuccess: (subscribed) => {
      markSubscribed(queryClient, slug, subscribed);
      if (!subscribed) {
        queryClient.setQueryData<Subscription[]>(queryKeys.subscribedChannels, (list) =>
          list?.filter((subscription) => subscription.slug !== slug),
        );
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions });
    },
    onError: (error, subscribe) => {
      if (isGoneOnSubscribe(error, subscribe, slug)) refreshChannels(queryClient);
    },
  });

  let state: SubscribeState = { kind: 'idle' };
  if (mutation.isPending) state = { kind: 'pending', subscribing: mutation.variables };
  else if (mutation.isSuccess) state = { kind: 'done', subscribed: mutation.data };
  else if (mutation.isError)
    state = { kind: 'failed', message: failureMessage(mutation.error, mutation.variables, slug) };

  return { state, setSubscribed: (subscribe: boolean) => mutation.mutate(subscribe) };
}

export function useSubscriptions() {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.subscribedChannels,
    queryFn: async ({ signal }) => {
      const found: Subscription[] = [];
      for (let page = 1; ; page += 1) {
        const { data } = await client.get<Schemas['SubscribedChannels']>('/api/imls/v2/channels/subscribed', {
          params: { page, per_page: MOST_PER_PAGE },
          signal,
        });
        found.push(...data.items);
        if (page >= data.pagination.numPages) return found;
      }
    },
    retry: retryUnlessNoDatabase,
  });
}

export function useSubscribedResources(perPage: number) {
  const client = useApiClient();
  return useQuery({
    queryKey: [...queryKeys.subscribedResources, perPage],
    queryFn: async ({ signal }) => {
      const { data } = await client.get<Schemas['ChannelResourcesResponse']>('/api/imls/v2/resources/subscribed', {
        params: { per_page: perPage },
        signal,
      });
      return searchResultOf(data);
    },
    placeholderData: keepPreviousData,
    retry: retryUnlessNoDatabase,
  });
}
