import { matchPath } from 'react-router';
import { fromSearchOf, MY_LIBRARY_START, myLibraryPath, routes } from '@/shared/config/routes';

export const tabs = [
  { key: 'home', label: 'Home', to: routes.home },
  { key: 'explore', label: 'Explore', to: routes.explore },
  { key: 'myLibrary', label: 'My Library', to: myLibraryPath(MY_LIBRARY_START) },
] as const;

export type TabKey = (typeof tabs)[number]['key'];

export interface PageInfo {
  path: string;
  title: string;
  tab: TabKey | null;
  followsSearch?: true;
}

const SEARCH_TAB: TabKey = 'home';

const pages: readonly (Omit<PageInfo, 'path'> & { pattern: string })[] = [
  { pattern: routes.home, title: 'Home', tab: 'home' },
  { pattern: routes.explore, title: 'Explore', tab: 'explore' },
  { pattern: routes.channel, title: 'Channel', tab: 'explore' },
  { pattern: routes.resource, title: 'Resource', tab: 'explore', followsSearch: true },
  { pattern: routes.library, title: 'Library', tab: 'explore' },
  { pattern: routes.search, title: 'Search', tab: SEARCH_TAB },
  // Before the My Library pattern, which also matches it: the router has no route below a section,
  // so the title and the tab must not say My Library
  { pattern: `${routes.myLibrarySection}/:below/*`, title: 'Page not found', tab: null },
  { pattern: `${routes.myLibrary}/*`, title: 'My Library', tab: 'myLibrary' },
  { pattern: routes.accessibility, title: 'Accessibility statement', tab: null },
  { pattern: routes.privacy, title: 'Privacy statement', tab: null },
  { pattern: routes.devComponents, title: 'Components', tab: null },
];

export function pageFor(pathname: string): PageInfo {
  for (const { pattern, title, tab, followsSearch } of pages) {
    const match = matchPath(pattern, pathname);
    if (match) return { path: match.pathnameBase, title, tab, followsSearch };
  }
  return { path: pathname, title: 'Page not found', tab: null };
}

export function activeTab(page: PageInfo, locationState: unknown): TabKey | null {
  return page.followsSearch && fromSearchOf(locationState) ? SEARCH_TAB : page.tab;
}

export function documentTitle(pageTitle: string): string {
  return `${pageTitle} · OME`;
}
