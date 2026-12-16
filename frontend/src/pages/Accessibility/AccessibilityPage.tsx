import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { PageHeader } from '@/shared/ui';

const READING_WIDTH = '70ch';
const ISSUES_URL = 'https://github.com/ISKME/Open-Metadata-Exchange/issues';

export function AccessibilityPage() {
  return (
    <Stack spacing={6} sx={{ maxWidth: READING_WIDTH }}>
      <PageHeader
        title="Accessibility statement"
        description="OME aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA."
      />
      <Stack component="section" spacing={3} aria-labelledby="a11y-works">
        <Typography variant="h2" id="a11y-works">
          What works
        </Typography>
        <Typography component="ul" sx={{ margin: 0, paddingInlineStart: 5 }}>
          <li>The navigation can be used with a keyboard, and a skip link leads past it.</li>
          <li>Focus is visible, and after a link it moves to the start of the new page.</li>
          <li>Every page has its own title.</li>
          <li>The navigation and this statement work from 320 px wide and at 400% zoom.</li>
          <li>Animations stop when your device asks for less motion.</li>
        </Typography>
      </Stack>
      {/* Remove a page from this list once it is rebuilt */}
      <Stack component="section" spacing={3} aria-labelledby="a11y-known">
        <Typography variant="h2" id="a11y-known">
          Known problems
        </Typography>
        <Typography>
          The channel, resource and library pages and My Library still come from the earlier frontend. They are rebuilt
          one by one. Until then some of their controls do not work with a keyboard or a screen reader, some have no
          main heading, and some do not fit a narrow screen.
        </Typography>
      </Stack>
      <Stack component="section" spacing={3} aria-labelledby="a11y-report">
        <Typography variant="h2" id="a11y-report">
          Report a problem
        </Typography>
        <Typography>
          Something you cannot use? Tell us in an <Link href={ISSUES_URL}>issue on GitHub</Link>, with the page and what
          went wrong.
        </Typography>
      </Stack>
    </Stack>
  );
}
