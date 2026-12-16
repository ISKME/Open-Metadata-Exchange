import { useMutation } from '@tanstack/react-query';
import { useApiClient, type Schemas } from '@/api';
import type { Resource } from '@/entities/resource';
import { savedState, stateAfterError, type SaveState } from '../model/saveState';

export function useSaveResource({ channel, id }: Pick<Resource, 'channel' | 'id'>) {
  const client = useApiClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await client.post<Schemas['SaveResponse']>(`/api/channel/${encodeURIComponent(channel)}/save`, {
        id,
      });
      return data;
    },
  });

  let state: SaveState = { kind: 'idle' };
  if (mutation.isPending) state = { kind: 'saving' };
  else if (mutation.isSuccess) state = savedState(mutation.data);
  else if (mutation.isError) state = stateAfterError(mutation.error);

  return { state, save: () => mutation.mutate() };
}
