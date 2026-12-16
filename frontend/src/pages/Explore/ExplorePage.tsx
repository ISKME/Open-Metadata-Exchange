import Stack from '@mui/material/Stack';
import { PageHeader } from '@/shared/ui';
import { ChannelList } from '@/widgets/ChannelList';

export function ExplorePage() {
  return (
    <Stack spacing={6}>
      <PageHeader
        title="Explore channels"
        description="Every channel on the exchange. A channel is one library's feed of resources."
      />
      <ChannelList withCount />
    </Stack>
  );
}
