import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState, type ReactNode } from 'react';
import { tokens } from '@/shared/theme';
import { AppLink, Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, SearchField } from '@/shared/ui';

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

export function ComponentGallery() {
  const [lastSearch, setLastSearch] = useState('');

  return (
    <Stack spacing={6} sx={{ maxWidth: tokens.contentMaxWidth, marginInline: 'auto', padding: { xs: 4, md: 6 } }}>
      <PageHeader
        title="Components"
        description="The shared components and design tokens of OME."
        actions={<Button variant="secondary">Action</Button>}
      />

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
