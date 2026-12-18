import type { ReactNode } from 'react';
import { AppLink, EmptyState } from '@/shared/ui';

export interface NoResourcesProps {
  page: number;
  pageCount: number;
  pathOf: (page: number) => string;
  title?: string;
  hint?: string;
  action?: ReactNode;
}

export function NoResources({ page, pageCount, pathOf, title = 'No resources found', hint, action }: NoResourcesProps) {
  if (page > pageCount) {
    return (
      <EmptyState
        title="This page is past the last page of results"
        action={<AppLink to={pathOf(pageCount)}>Go to page {pageCount}</AppLink>}
      />
    );
  }
  return <EmptyState title={title} message={hint} action={action} />;
}
