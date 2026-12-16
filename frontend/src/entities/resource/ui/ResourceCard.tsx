import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { channelPath } from '@/shared/config/routes';
import { AppLink, Card, type CardHeading } from '@/shared/ui';
import { resourcePath, updatedOn, type Resource } from '../model/resource';

const ABSTRACT_LINES = 3;

export interface ResourceCardProps {
  resource: Resource;
  channelName: string;
  titleAs?: CardHeading;
  logo: ReactNode;
}

export function ResourceCard({ resource, channelName, titleAs = 'h2', logo }: ResourceCardProps) {
  return (
    <Card component="article" sx={{ blockSize: '100%', display: 'flex', gap: 4, alignItems: 'flex-start' }}>
      {logo}
      <Stack spacing={1} sx={{ minInlineSize: 0 }}>
        <Typography variant="h3" component={titleAs} sx={{ overflowWrap: 'anywhere' }}>
          <AppLink to={resourcePath(resource)}>{resource.title}</AppLink>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          <AppLink to={channelPath(resource.channel)}>{channelName}</AppLink> · {updatedOn(resource.timestamp)}
        </Typography>
        {resource.abstract && (
          <Typography
            variant="body1"
            sx={{
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: ABSTRACT_LINES,
              overflow: 'hidden',
            }}
          >
            {resource.abstract}
          </Typography>
        )}
      </Stack>
    </Card>
  );
}
