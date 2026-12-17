import { LIBRARY_SECTIONS, type LibrarySection } from '@/shared/config/routes';

const OLD_SECTIONS = new Map<string, LibrarySection>(
  Object.entries({
    main: 'saved',
    'subscribed-collections': 'subscribed',
    'subscribed-preferences': 'subscribed',
    'subscribed-updates': 'subscribed',
    'shared-collections': 'shared',
    'shared-preferences': 'shared',
    'shared-updates': 'shared',
  }),
);

function isSection(segment: string): segment is LibrarySection {
  return (LIBRARY_SECTIONS as readonly string[]).includes(segment);
}

export function librarySectionOf(segment: string): LibrarySection | null {
  if (isSection(segment)) return segment;
  return OLD_SECTIONS.get(segment) ?? null;
}

export function libraryDescription(libraryName: string | undefined): string {
  const owner = libraryName ?? 'your library';
  return `What ${owner} saved from OME, the channels it follows and what it shares.`;
}

export function sectionLabel(section: LibrarySection, libraryName: string | undefined): string {
  switch (section) {
    case 'saved':
      return 'Saved';
    case 'subscribed':
      return 'Subscribed';
    case 'shared':
      return libraryName ? `Shared by ${libraryName}` : 'Shared';
    default: {
      const unhandled: never = section;
      return unhandled;
    }
  }
}
