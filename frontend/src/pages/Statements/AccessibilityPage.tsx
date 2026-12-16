import Typography from '@mui/material/Typography';
import { ExternalLink } from '@/shared/ui';
import { ISSUES_URL } from './links';
import { StatementList, StatementPage, StatementSection } from './StatementPage';

export function AccessibilityPage() {
  return (
    <StatementPage title="Accessibility statement" updated="10 December 2026">
      <Typography variant="body1">
        The Open Metadata Exchange (OME) wants everyone to be able to find, save and follow open educational resources,
        also with a screen reader, a keyboard, zoom or another assistive technology.
      </Typography>
      <StatementSection title="Conformance status">
        <Typography variant="body1">
          This app partially conforms to the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. The app itself
          meets level AA. Partially, because the titles, descriptions, logos and links of a resource come from the
          library that shares it, and OME does not check them.
        </Typography>
      </StatementSection>
      <StatementSection title="How we check it">
        <StatementList
          items={[
            'An evaluation of Home and a resource page with the WCAG-EM method of the W3C.',
            'An automatic check with axe of every page at a width of 320, 768 and 1024 pixels, on every change to the code.',
            'Every task with only a keyboard, with a visible focus and a link to skip to the content.',
            'Text zoomed to 200% and pages at 320 pixels wide, without scrolling sideways.',
          ]}
        />
      </StatementSection>
      <StatementSection title="Known limitations">
        <StatementList
          items={[
            'The text of a resource is shown as the library shares it. A missing summary or an unclear title comes from that library.',
            'A resource opens on the website of its source, which has its own accessibility.',
            'Inside the website of a library, the header, footer and menus belong to that website.',
          ]}
        />
      </StatementSection>
      <StatementSection title="Feedback">
        <Typography variant="body1">
          Is something hard to use, or does it not work with your assistive technology? Tell the library that runs this
          node, or report it as an issue of the OME project:{' '}
          <ExternalLink href={ISSUES_URL}>OME issues on GitHub</ExternalLink>.
        </Typography>
      </StatementSection>
    </StatementPage>
  );
}
