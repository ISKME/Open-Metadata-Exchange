import { ChannelLogo, displayName } from '@/entities/channel';
import { ResourceRow, type Resource, type SearchResult } from '@/entities/resource';
import { SaveButton } from '@/features/SaveResource';
import type { FromSearch } from '@/shared/config/routes';
import { RowList, type RowHeading } from '@/shared/ui';

export interface ResourceListProps {
  result: SearchResult;
  titleAs?: RowHeading;
  withChannel?: boolean;
  withSave?: boolean;
  linkState?: FromSearch;
  isNew?: (resource: Resource) => boolean;
}

export function ResourceList({
  result,
  titleAs,
  withChannel = true,
  withSave = true,
  linkState,
  isNew,
}: ResourceListProps) {
  const names = new Map(result.channels.map(({ slug, name }) => [slug, displayName({ slug, name })]));
  return (
    <RowList>
      {result.resources.map((resource) => (
        <li key={`${resource.channel}/${resource.id}`}>
          <ResourceRow
            resource={resource}
            channelName={withChannel ? (names.get(resource.channel) ?? resource.channel) : undefined}
            titleAs={titleAs}
            linkState={linkState}
            isNew={isNew?.(resource)}
            tile={<ChannelLogo channel={{ slug: resource.channel, logo: resource.channelLogo }} />}
            action={withSave ? <SaveButton resource={resource} /> : undefined}
          />
        </li>
      ))}
    </RowList>
  );
}
