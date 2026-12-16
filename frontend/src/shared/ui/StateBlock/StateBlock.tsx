import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { iconSize } from '@/shared/theme/tokens';
import { Button } from '../Button/Button';

type TitleElement = 'p' | 'h1';

interface StateBlockProps {
  title: string;
  titleAs?: TitleElement;
  message?: string;
  // Above the text, such as a spinner
  visual?: ReactNode;
  // Below the text, such as a button
  action?: ReactNode;
}

function StateBlock({ title, titleAs = 'p', message, visual, action }: StateBlockProps) {
  return (
    <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center', paddingBlock: 7, paddingInline: 4 }}>
      {visual}
      <Typography variant="subtitle1" component={titleAs}>
        {title}
      </Typography>
      {message && (
        <Typography variant="body1" color="text.secondary">
          {message}
        </Typography>
      )}
      {action && <Stack sx={{ paddingBlockStart: 2 }}>{action}</Stack>}
    </Stack>
  );
}

export interface LoadingStateProps {
  title?: string;
}

export function LoadingState({ title = 'Loading…' }: LoadingStateProps) {
  return (
    <div role="status">
      <StateBlock title={title} visual={<CircularProgress size={iconSize.lg} aria-hidden />} />
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  titleAs?: TitleElement;
  message?: string;
  action?: ReactNode;
}

export function EmptyState({ title, titleAs, message, action }: EmptyStateProps) {
  return <StateBlock title={title} titleAs={titleAs} message={message} action={action} />;
}

export interface ErrorStateProps {
  title?: string;
  titleAs?: TitleElement;
  message?: string;
  onRetry?: () => void;
  // Another way out, such as a link to Home
  action?: ReactNode;
}

export function ErrorState({ title = 'Something went wrong', titleAs, message, onRetry, action }: ErrorStateProps) {
  return (
    <div role="alert">
      <StateBlock
        title={title}
        titleAs={titleAs}
        message={message}
        action={
          (onRetry || action) && (
            <Stack
              direction="row"
              spacing={3}
              sx={{ alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}
            >
              {onRetry && (
                <Button variant="secondary" onClick={onRetry}>
                  Try again
                </Button>
              )}
              {action}
            </Stack>
          )
        }
      />
    </div>
  );
}
