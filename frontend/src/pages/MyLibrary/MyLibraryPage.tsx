import Stack from '@mui/material/Stack';
import { useId } from 'react';
import { Navigate, useParams } from 'react-router';
import { useNodeLibrary } from '@/entities/channel';
import { LIBRARY_SECTIONS, MY_LIBRARY_START, myLibraryPath, type LibrarySection } from '@/shared/config/routes';
import { AppLink, EmptyState, PageHeader, TabLinks, VisuallyHidden } from '@/shared/ui';
import { librarySectionOf, sectionLabel } from './librarySections';
import { SavedSection } from './SavedSection';
import { SharedSection } from './SharedSection';
import { SubscribedSection } from './SubscribedSection';

function SectionContent({ section }: { section: LibrarySection }) {
  switch (section) {
    case 'saved':
      return <SavedSection />;
    case 'subscribed':
      return <SubscribedSection />;
    case 'shared':
      return <SharedSection />;
    default: {
      const unhandled: never = section;
      return unhandled;
    }
  }
}

function MyLibrarySection({ section }: { section: LibrarySection }) {
  const { data: library } = useNodeLibrary();
  const panelId = useId();
  const links = LIBRARY_SECTIONS.map((key) => ({
    key,
    label: sectionLabel(key, library?.name),
    to: myLibraryPath(key),
  }));
  const owner = library?.name ?? 'your library';

  return (
    <Stack spacing={5}>
      <PageHeader
        title="My Library"
        description={`What ${owner} saved from OME, the channels it follows and what it shares.`}
      />
      <TabLinks label="My Library" links={links} active={section} />
      <Stack component="section" aria-labelledby={panelId} spacing={4}>
        <VisuallyHidden component="h2" id={panelId}>
          {sectionLabel(section, library?.name)}
        </VisuallyHidden>
        <SectionContent section={section} />
      </Stack>
    </Stack>
  );
}

export function MyLibraryPage() {
  const { section: segment } = useParams();
  if (segment === undefined) return <Navigate to={myLibraryPath(MY_LIBRARY_START)} replace />;
  const section = librarySectionOf(segment);
  if (!section) {
    return (
      <EmptyState
        titleAs="h1"
        title="My Library has no such page"
        action={<AppLink to={myLibraryPath(MY_LIBRARY_START)}>Open My Library</AppLink>}
      />
    );
  }
  if (section !== segment) return <Navigate to={myLibraryPath(section)} replace />;
  return <MyLibrarySection section={section} />;
}
