import Typography from '@mui/material/Typography';
import { myLibraryPath } from '@/shared/config/routes';
import { AppLink } from '@/shared/ui';

export function NodeLibraryNote({ children }: { children: string }) {
  return (
    <Typography variant="body1">
      {children} <AppLink to={myLibraryPath('shared')}>See what it shares in My Library</AppLink>
    </Typography>
  );
}
