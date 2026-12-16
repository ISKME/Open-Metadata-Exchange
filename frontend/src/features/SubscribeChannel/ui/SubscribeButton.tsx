import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import { displayName, NodeLibraryLabel, useIsNodeChannel, type Channel } from '@/entities/channel';
import { Button } from '@/shared/ui';
import { useSubscribe } from '../api/subscriptions';
import { buttonName, buttonText, doneMessage } from '../model/subscribeState';

const messageSx = { maxInlineSize: '28ch' } as const;

export function SubscribeButton({ channel }: { channel: Pick<Channel, 'name' | 'slug' | 'subscribed'> }) {
  const nodeChannel = useIsNodeChannel(channel.slug);
  const { state, setSubscribed } = useSubscribe(channel.slug);
  if (nodeChannel && !channel.subscribed && state.kind === 'idle') return <NodeLibraryLabel />;

  const { subscribed } = channel;
  const name = displayName(channel);
  const pending = state.kind === 'pending';
  return (
    <Stack spacing={1} sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' } }}>
      <Button
        variant="secondary"
        done={subscribed}
        onClick={pending ? undefined : () => setSubscribed(!subscribed)}
        // Use aria-disabled and not disabled, because a disabled button loses the keyboard focus while the request runs
        aria-disabled={pending}
        aria-label={buttonName(subscribed, state, name)}
      >
        {buttonText(subscribed, state)}
      </Button>
      <Typography role="status" sx={visuallyHidden}>
        {state.kind === 'done' ? doneMessage(state.subscribed, name) : ''}
      </Typography>
      {state.kind === 'failed' && (
        <Typography role="alert" variant="body2" color="error" sx={messageSx}>
          {state.message}
        </Typography>
      )}
    </Stack>
  );
}
