import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { queryKeys, useApiClient, type Schemas } from '@/api';
import { isAlreadySaved, savedState, stateAfterError, type SaveState } from '../model/saveState';
import type { SaveTarget } from '../model/saveTarget';

const LISTS_WITH_CARDS = [queryKeys.resources, queryKeys.resource, queryKeys.subscribedResources, queryKeys.saved];

function refreshCards(queryClient: QueryClient): void {
  LISTS_WITH_CARDS.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
}

export function refreshAfterError(queryClient: QueryClient, error: unknown): void {
  if (isAlreadySaved(error)) refreshCards(queryClient);
}

export function useSaveResource({ channel, id, savedUrl }: SaveTarget) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await client.post<Schemas['SaveResponse']>(`/api/channel/${encodeURIComponent(channel)}/save`, {
        id,
      });
      return data;
    },
    onSuccess: () => refreshCards(queryClient),
    onError: (error) => refreshAfterError(queryClient, error),
  });

  let state: SaveState = savedUrl ? { kind: 'saved', cmsUrl: savedUrl } : { kind: 'idle' };
  if (mutation.isPending) state = { kind: 'saving' };
  else if (mutation.isSuccess) state = savedState(mutation.data);
  else if (mutation.isError) state = stateAfterError(mutation.error);

  return { state, save: () => mutation.mutate() };
}
