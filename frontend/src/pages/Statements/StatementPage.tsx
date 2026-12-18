import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type ReactNode, useId } from 'react';
import { PageHeader } from '@/shared/ui';

export interface StatementPageProps {
  title: string;
  updated: string;
  children: ReactNode;
}

export function StatementPage({ title, updated, children }: StatementPageProps) {
  return (
    <Stack spacing={6} sx={{ maxWidth: '70ch' }}>
      <PageHeader title={title} description={`Last updated on ${updated}.`} />
      {children}
    </Stack>
  );
}

export function StatementSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <Stack component="section" spacing={3} aria-labelledby={headingId}>
      <Typography variant="h2" id={headingId}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

export function StatementList({ items }: { items: readonly string[] }) {
  return (
    <Stack component="ul" spacing={2} sx={{ margin: 0, paddingInlineStart: 5 }}>
      {items.map((item) => (
        <Typography component="li" variant="body1" key={item}>
          {item}
        </Typography>
      ))}
    </Stack>
  );
}
