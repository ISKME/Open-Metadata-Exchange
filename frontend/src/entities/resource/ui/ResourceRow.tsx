import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { channelPath, type FromSearch } from '@/shared/config/routes';
import { shortDate } from '@/shared/lib';
import { AppLink, ListRow, RowTitle, TagList, type CardHeading } from '@/shared/ui';
import { resourcePath, type Resource } from '../model/resource';

const ABSTRACT_LINES = 2;
const MOST_SUBJECTS = 3;

export interface ResourceRowProps {
  resource: Resource;
  channelName?: string;
  tile: ReactNode;
  titleAs?: CardHeading;
  action?: ReactNode;
  linkState?: FromSearch;
}

export function ResourceRow({ resource, channelName, tile, titleAs = 'h2', action, linkState }: ResourceRowProps) {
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
        {shortDate(resource.timestamp)}
      </Typography>
      {resource.abstract && (
        <Typography
          variant="body1"
          sx={{
            display: { xs: 'none', sm: '-webkit-box' },
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: ABSTRACT_LINES,
            overflow: 'hidden',
          }}
        >
          {resource.abstract}
        </Typography>
      )}
      <TagList label="Subjects" labels={resource.subjects.slice(0, MOST_SUBJECTS)} />
    </ListRow>
  );
}
