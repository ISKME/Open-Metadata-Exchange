import CloudOffOutlined from '@mui/icons-material/CloudOffOutlined';
import SearchOff from '@mui/icons-material/SearchOff';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import type { Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { iconSize } from '@/shared/theme/tokens';
import { Button } from '../Button/Button';
import { panelSx } from '../panelSx';

type TitleElement = 'p' | 'h1';
type Tone = 'neutral' | 'danger';

const BADGE_SIZE = 56;
const MESSAGE_WIDTH = '48ch';

interface StateBlockProps {
  title: string;
  titleAs?: TitleElement;
  message?: string;
  visual?: ReactNode;
  action?: ReactNode;
}

function StateBlock({ title, titleAs = 'p', message, visual, action }: StateBlockProps) {
  return (
    <Stack spacing={2} sx={{ ...panelSx, alignItems: 'center', textAlign: 'center', paddingBlock: 7 }}>
      {visual && <Box sx={{ paddingBlockEnd: 2 }}>{visual}</Box>}
      <Typography variant="h2" component={titleAs}>
        {title}
      </Typography>
      {message && (
        <Typography variant="body1" color="text.secondary" sx={{ maxInlineSize: MESSAGE_WIDTH }}>
          {message}
        </Typography>
      )}
      {action && <Stack sx={{ paddingBlockStart: 3, alignItems: 'center', gap: 3 }}>{action}</Stack>}
    </Stack>
  );
}

function toneColors(theme: Theme, tone: Tone) {
  if (tone === 'danger') return { color: theme.palette.ome.danger, backgroundColor: theme.palette.ome.dangerTint };
  return { color: theme.palette.ome.textMuted, backgroundColor: theme.palette.ome.surfaceMuted };
}

function IconBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <Box
      aria-hidden
      sx={(theme) => ({
        display: 'grid',
        placeItems: 'center',
        inlineSize: BADGE_SIZE,
        blockSize: BADGE_SIZE,
        borderRadius: '50%',
        fontSize: iconSize.lg,
        ...toneColors(theme, tone),
      })}
    >
      {children}
    </Box>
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
  return (
    <StateBlock
      title={title}
      titleAs={titleAs}
      message={message}
      action={action}
      visual={
        <IconBadge tone="neutral">
          <SearchOff fontSize="inherit" />
        </IconBadge>
      }
    />
  );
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
        visual={
          <IconBadge tone="danger">
            <CloudOffOutlined fontSize="inherit" />
          </IconBadge>
        }
        action={
          (onRetry || action) && (
            <>
              {onRetry && (
                <Button variant="secondary" onClick={onRetry}>
                  Try again
                </Button>
              )}
              {action}
            </>
          )
        }
      />
    </div>
  );
}
