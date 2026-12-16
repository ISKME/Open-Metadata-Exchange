import { ChannelLogo, displayName } from '@/entities/channel';
import { ResourceRow, type SearchResult } from '@/entities/resource';
import { SaveButton } from '@/features/SaveResource';
import type { FromSearch } from '@/shared/config/routes';
import { RowList, type CardHeading } from '@/shared/ui';

export interface ResourceListProps {
  result: SearchResult;
  titleAs?: CardHeading;
  linkState?: FromSearch;
}

export function ResourceList({ result, titleAs, linkState }: ResourceListProps) {
  const names = new Map(result.channels.map(({ slug, name }) => [slug, displayName({ slug, name })]));
  return (
    <RowList>
      {result.resources.map((resource) => (
        <li key={`${resource.channel}/${resource.id}`}>
          <ResourceRow
            resource={resource}
            channelName={names.get(resource.channel) ?? resource.channel}
            titleAs={titleAs}
            linkState={linkState}
            tile={<ChannelLogo channel={{ slug: resource.channel, logo: resource.thumbnail }} />}
            action={<SaveButton resource={resource} />}
          />
        </li>
      ))}
    </RowList>
  );
}
