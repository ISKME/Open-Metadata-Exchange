import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { routes } from '@/shared/config/routes';
import { capitalized } from '@/shared/lib';
import { tokens } from '@/shared/theme';
import {
  AppLink,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterPanel,
  LoadingState,
  PageHeader,
  SearchField,
  SelectField,
  TabLinks,
} from '@/shared/ui';

const swatches = Object.entries(tokens.color);

const SWATCH_MIN_WIDTH = 160;
const SWATCH_HEIGHT = 40;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack component="section" spacing={4} sx={{ marginBlockEnd: 7 }}>
      <Typography variant="h2">{title}</Typography>
      {children}
    </Stack>
  );
}

const demoTabs = ['first', 'second', 'third'] as const;
type DemoTab = (typeof demoTabs)[number];

const sortOptions = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'name', label: 'Name A to Z' },
  { value: 'resources', label: 'Most resources' },
] as const;

function MotionSection() {
  const [params] = useSearchParams();
  const activeTab = demoTabs.find((tab) => tab === params.get('tab')) ?? 'first';
  const [sort, setSort] = useState<(typeof sortOptions)[number]['value']>('updated');
  const links = demoTabs.map((key) => ({
    key,
    label: `${capitalized(key)} tab`,
    to: `${routes.devComponents}?tab=${key}`,
  }));

  return (
    <Section title="Motion">
      <Typography variant="body2" color="text.secondary">
        Hover and press each element. With reduce motion on in the system settings, nothing moves.
      </Typography>
      <Stack spacing={2}>
        <Typography variant="subtitle1">
          Tabs: the line slides to the tab you open, and grows under the one you hover
        </Typography>
        <TabLinks<DemoTab> label="Demo tabs" links={links} active={activeTab} />
      </Stack>
      <Stack spacing={2}>
        <Typography variant="subtitle1">Buttons: darker on hover, a little smaller while pressed</Typography>
        <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap', alignItems: 'center' }} useFlexGap>
          <Button>Search</Button>
          <Button variant="secondary">Subscribe</Button>
          <Button variant="secondary">Save to My Library</Button>
          <Button variant="ghost">Clear filters</Button>
        </Stack>
      </Stack>
      <Stack spacing={2} sx={{ maxInlineSize: 280 }}>
        <Typography variant="subtitle1">Menu: opens just under its field</Typography>
        <SelectField label="Sort" value={sort} options={sortOptions} onChange={setSort} />
      </Stack>
      <Stack spacing={2}>
        <Typography variant="subtitle1">
          Filters on a phone and the main menu below a tablet: slide open (make the window narrow)
        </Typography>
        <FilterPanel activeCount={1}>
          <Card sx={{ padding: 4 }}>
            <Typography variant="body2">The filters of the page.</Typography>
          </Card>
        </FilterPanel>
      </Stack>
    </Section>
  );
}

export function ComponentGallery() {
  const [lastSearch, setLastSearch] = useState('');

  return (
    <Stack spacing={6} sx={{ maxWidth: tokens.contentMaxWidth, marginInline: 'auto', padding: { xs: 4, md: 6 } }}>
      <PageHeader
        title="Components"
        description="The shared components and design tokens of OME."
        actions={<Button variant="secondary">Action</Button>}
      />

      <MotionSection />

      <Section title="Colours">
        <Box
          component="ul"
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(${SWATCH_MIN_WIDTH}px, 1fr))`,
            gap: 3,
            padding: 0,
            margin: 0,
            listStyle: 'none',
          }}
        >
          {swatches.map(([name, value]) => (
            <Card key={name} component="li" sx={{ padding: 3 }}>
              <Box
                sx={{
                  blockSize: SWATCH_HEIGHT,
                  borderRadius: 1,
                  backgroundColor: value,
                  border: 1,
                  borderColor: 'divider',
                }}
              />
              <Typography variant="body2" sx={{ marginBlockStart: 2 }}>
                {name}
              </Typography>
            </Card>
          ))}
        </Box>
      </Section>

      <Section title="Type">
        <Typography variant="h1" component="p">
          Page title
        </Typography>
        <Typography variant="h2" component="p">
          Section title
        </Typography>
        <Typography variant="h3" component="p">
          Card title
        </Typography>
        <Typography variant="subtitle1">Body strong</Typography>
        <Typography variant="body1">Body text that a librarian reads.</Typography>
        <Typography variant="body2" color="text.secondary">
          Small text
        </Typography>
        <Typography variant="overline">Label</Typography>
      </Section>

      <Section title="Buttons and links">
        <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button disabled>Disabled</Button>
          <AppLink to="/explore">A link to Explore</AppLink>
        </Stack>
      </Section>

      <Section title="Search field">
        <SearchField label="Search resources" onSearch={setLastSearch} />
        <Typography variant="body2" role="status">
          {lastSearch ? `Searched for "${lastSearch}"` : 'No search yet'}
        </Typography>
      </Section>

      <Section title="States">
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={4}>
          <Card sx={{ flex: 1 }}>
            <LoadingState />
          </Card>
          <Card sx={{ flex: 1 }}>
            <EmptyState
              title="No resources yet"
              message="This channel has no resources."
              action={<Button variant="secondary">Explore channels</Button>}
            />
          </Card>
          <Card sx={{ flex: 1 }}>
            <ErrorState message="The node could not be reached." onRetry={() => setLastSearch('')} />
          </Card>
        </Stack>
      </Section>
    </Stack>
  );
}
