import { ChannelLogo, displayName } from '@/entities/channel';
import { ResourceCard, type SearchResult } from '@/entities/resource';
import { CardList, type CardHeading } from '@/shared/ui';

export interface ResourceListProps {
  result: SearchResult;
  titleAs?: CardHeading;
}

export function ResourceList({ result, titleAs }: ResourceListProps) {
  const names = new Map(result.channels.map(({ slug, name }) => [slug, displayName({ slug, name })]));
  return (
    <CardList>
      {result.resources.map((resource) => (
        <li key={`${resource.channel}/${resource.id}`}>
          <ResourceCard
            resource={resource}
            channelName={names.get(resource.channel) ?? resource.channel}
            titleAs={titleAs}
            logo={<ChannelLogo channel={{ slug: resource.channel, logo: resource.thumbnail }} />}
          />
        </li>
      ))}
    </CardList>
  );
}
