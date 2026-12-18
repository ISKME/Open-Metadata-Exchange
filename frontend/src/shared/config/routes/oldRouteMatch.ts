import { oldRoutes } from './oldRoutes';
import { routes } from './paths';

const OLD_PREFIX = 'imls';
const OLD_PREFIX_PATTERN = new RegExp(`^/${OLD_PREFIX}(?=/|$)`);

// Router paths that may be an old route, with or without /imls. Without it is what the router
// sees when the app itself is mounted under /imls.
export const oldRoutePaths: readonly string[] = [
  `${OLD_PREFIX}/*`,
  ...oldRoutes.filter(({ stillARoute }) => !stillARoute).map(({ prefix }) => `${prefix}/*`),
];

function decodeGroups(groups: (string | undefined)[]): string[] | null {
  try {
    return groups.map((group) => (group === undefined ? '' : decodeURIComponent(group)));
  } catch {
    return null;
  }
}

export function newPathForOldRoute(pathname: string): string | null {
  const hadPrefix = OLD_PREFIX_PATTERN.test(pathname);
  const path = pathname.replace(OLD_PREFIX_PATTERN, '') || '/';
  if (hadPrefix && path === '/') return routes.home;
  for (const { pattern, toNewPath } of oldRoutes) {
    const match = pattern.exec(path);
    if (match) {
      // The pathname is still encoded and generatePath encodes again
      const groups = decodeGroups(match.slice(1));
      if (!groups) return null;
      const newPath = toNewPath(groups);
      // Without the prefix, a path that already is its new path is not a move: it would loop
      return hadPrefix || newPath !== path ? newPath : null;
    }
  }
  return null;
}
