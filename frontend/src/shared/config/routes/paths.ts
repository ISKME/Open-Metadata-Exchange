import { generatePath } from 'react-router';
import { FIRST_PAGE, withPage, withSearch } from './params';

// The routes of the app, relative to where it is mounted (see mountOme).
export const routes = {
  home: '/',
  explore: '/explore',
  channels: '/channels',
  channel: '/channels/:channel',
  resource: '/channels/:channel/resources/:id',
  search: '/search',
  library: '/libraries/:name',
  myLibrary: '/my-library',
  myLibrarySection: '/my-library/:section',
  accessibility: '/accessibility',
  privacy: '/privacy',
  devComponents: '/dev/components',
} as const satisfies Record<string, `/${string}`>;

export const LIBRARY_SECTIONS = ['saved', 'subscribed', 'shared'] as const;
export type LibrarySection = (typeof LIBRARY_SECTIONS)[number];

export const MY_LIBRARY_START: LibrarySection = 'shared';

export function myLibraryPath(section: LibrarySection, page = FIRST_PAGE): string {
  return withSearch(
    generatePath(routes.myLibrarySection, { section }),
    withPage(new URLSearchParams(), page).toString(),
  );
}

export function libraryPath(name: string): string {
  return generatePath(routes.library, { name });
}
