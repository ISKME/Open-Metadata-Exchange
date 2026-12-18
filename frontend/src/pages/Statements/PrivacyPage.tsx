import Typography from '@mui/material/Typography';
import { ExternalLink } from '@/shared/ui';
import { ISSUES_URL } from './links';
import { StatementList, StatementPage, StatementSection } from './StatementPage';

export function PrivacyPage() {
  return (
    <StatementPage title="Privacy statement" updated="10 December 2026">
      <Typography variant="body1">
        This app of the Open Metadata Exchange (OME) runs on a node of a library. The library that runs the node is
        responsible for the data on it.
      </Typography>
      <StatementSection title="What the node keeps">
        <StatementList
          items={[
            'The channels this node subscribes to.',
            'The resources that were saved to the library website, with a link to the saved copy.',
            'The web server may log requests with an IP address, as any web server does. The library decides how long.',
          ]}
        />
        <Typography variant="body1">
          There are no accounts in this app, so the subscriptions and saved resources are not linked to a person.
        </Typography>
      </StatementSection>
      <StatementSection title="What your browser keeps">
        <Typography variant="body1">
          The time of your previous visit, in the storage of your browser, to mark the resources that are new since
          then. It never leaves your browser. Clearing the data of this website removes it.
        </Typography>
      </StatementSection>
      <StatementSection title="What OME does not do">
        <StatementList items={['No cookies.', 'No analytics or tracking.', 'No advertising.']} />
      </StatementSection>
      <StatementSection title="Other websites">
        <Typography variant="body1">
          Logos of channels load from other websites, often that of their library, and a resource opens on the website
          of its source. Those websites have their own privacy policy.
        </Typography>
      </StatementSection>
      <StatementSection title="Questions">
        <Typography variant="body1">
          Ask the library that runs this node, or the OME project:{' '}
          <ExternalLink href={ISSUES_URL}>OME issues on GitHub</ExternalLink>.
        </Typography>
      </StatementSection>
    </StatementPage>
  );
}
