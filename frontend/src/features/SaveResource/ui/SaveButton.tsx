import BookmarkBorder from '@mui/icons-material/BookmarkBorder';
import Check from '@mui/icons-material/Check';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import { useEffect, useRef, type Ref } from 'react';
import { useIsNodeChannel } from '@/entities/channel';
import type { Resource } from '@/entities/resource';
import { targetSize } from '@/shared/theme/tokens';
import { Button } from '@/shared/ui';
import { useSaveResource } from '../api/useSaveResource';
import type { SaveState } from '../model/saveState';

const savedSx = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  minBlockSize: targetSize,
  paddingInline: 4,
  borderRadius: 1,
  typography: 'button',
  backgroundColor: 'primary.light',
  color: 'ome.textBrand',
} as const;

function buttonText(state: SaveState): string {
  if (state.kind === 'saving') return 'Saving…';
  if (state.kind === 'failed') return 'Try again';
  return 'Save to My Library';
}

interface SavedProps {
  cmsUrl: string | null;
  ref: Ref<HTMLElement>;
}

function Saved({ cmsUrl, ref }: SavedProps) {
  if (!cmsUrl) {
    return (
      <Box ref={ref} tabIndex={-1} sx={savedSx}>
        <Check aria-hidden fontSize="small" />
        Saved
      </Box>
    );
  }
  return (
    <Box
      ref={ref}
      component="a"
      href={cmsUrl}
      target="_blank"
      rel="noopener"
      sx={{ ...savedSx, textDecoration: 'none' }}
    >
      <Check aria-hidden fontSize="small" />
      Saved
      <Box component="span" sx={visuallyHidden}>
        , open it in your library (new tab)
      </Box>
    </Box>
  );
}

interface SaveControlProps {
  resource: Pick<Resource, 'title'>;
  state: SaveState;
  save: () => void;
  resultRef: Ref<HTMLElement>;
}

function SaveControl({ resource, state, save, resultRef }: SaveControlProps) {
  if (state.kind === 'saved') return <Saved cmsUrl={state.cmsUrl} ref={resultRef} />;

  const failure = state.kind === 'failed' ? state : null;
  const saving = state.kind === 'saving';
  return (
    <Stack spacing={1} sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' } }}>
      {(!failure || failure.canRetry) && (
        <Button
          variant="secondary"
          startIcon={<BookmarkBorder aria-hidden />}
          onClick={saving ? undefined : save}
          // Not disabled: a disabled button drops the keyboard focus while it saves
          aria-disabled={saving}
          aria-label={`${buttonText(state)}: ${resource.title}`}
        >
          {buttonText(state)}
        </Button>
      )}
      {failure && (
        <Typography
          ref={failure.canRetry ? undefined : resultRef}
          tabIndex={-1}
          role="alert"
          variant="body2"
          color="error"
        >
          {failure.message}
        </Typography>
      )}
    </Stack>
  );
}

export function SaveButton({ resource }: { resource: Pick<Resource, 'channel' | 'id' | 'title'> }) {
  const { state, save } = useSaveResource(resource);
  const nodeChannel = useIsNodeChannel(resource.channel);
  const resultRef = useRef<HTMLElement>(null);
  const pressedRef = useRef(false);
  const done = state.kind === 'saved' || (state.kind === 'failed' && !state.canRetry);

  function press() {
    pressedRef.current = true;
    save();
  }

  useEffect(() => {
    if (done && pressedRef.current) resultRef.current?.focus();
  }, [done]);

  if (nodeChannel && state.kind === 'idle') return null;
  return <SaveControl resource={resource} state={state} save={press} resultRef={resultRef} />;
}
