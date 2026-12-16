import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { channelPath, type FromSearch } from '@/shared/config/routes';
import { shortDate } from '@/shared/lib';
import { AppLink, ListRow, RowTitle, TagList, type CardHeading } from '@/shared/ui';
import { resourcePath, type Resource } from '../model/resource';

const MOST_SUBJECTS = 3;

const newLabelSx = {
  marginInlineStart: 2,
  paddingInline: 2,
  borderRadius: 1,
  fontWeight: 600,
  whiteSpace: 'nowrap',
  backgroundColor: 'primary.light',
  color: 'ome.textBrand',
} as const;

export interface ResourceRowProps {
  resource: Resource;
  channelName?: string;
  tile: ReactNode;
  titleAs?: CardHeading;
  action?: ReactNode;
  linkState?: FromSearch;
  isNew?: boolean;
}

export function ResourceRow({
  resource,
  channelName,
  tile,
  titleAs = 'h2',
  action,
  linkState,
  isNew = false,
}: ResourceRowProps) {
  return (
    <ListRow tile={tile} action={action}>
      <RowTitle to={resourcePath(resource)} titleAs={titleAs} linkState={linkState}>
        {resource.title}
      </RowTitle>
      <Typography variant="body2" color="text.secondary">
        {channelName && (
          <>
            <AppLink to={channelPath(resource.channel)}>{channelName}</AppLink>
            {' · '}
          </>
        )}
        <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
          {shortDate(resource.timestamp)}
        </Box>
        {isNew && (
          <Box component="span" sx={newLabelSx}>
            New
          </Box>
        )}
      </Typography>
      <TagList label="Subjects" labels={resource.subjects.slice(0, MOST_SUBJECTS)} />
    </ListRow>
  );
}
