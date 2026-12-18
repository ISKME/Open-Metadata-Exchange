import Box from '@mui/material/Box';
import { Link as RouterLink } from 'react-router';
import { pageItems } from '@/shared/lib';
import { focusRing } from '@/shared/theme';
import { targetSize } from '@/shared/theme/tokens';

export interface PaginationProps {
  page: number;
  pageCount: number;
  pathOf: (page: number) => string;
  label: string;
  onNavigate: () => void;
}

const linkSx = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minInlineSize: targetSize,
  minBlockSize: targetSize,
  paddingInline: 3,
  borderRadius: 1,
  typography: 'button',
  color: 'ome.link',
  '&:focus-visible': focusRing,
  '&[aria-current="page"]': { backgroundColor: 'primary.main', color: 'primary.contrastText', textDecoration: 'none' },
} as const;

export function Pagination({ page, pageCount, pathOf, label, onNavigate }: PaginationProps) {
  if (pageCount <= 1 || page > pageCount) return null;
  const items = pageItems(page, pageCount);
  return (
    <Box component="nav" aria-label={label}>
      <Box component="ul" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, margin: 0, padding: 0, listStyle: 'none' }}>
        {page > 1 && (
          <li>
            <Box component={RouterLink} to={pathOf(page - 1)} onClick={onNavigate} sx={linkSx}>
              Previous
            </Box>
          </li>
        )}
        {items.map((item, index) =>
          item === 'gap' ? (
            <Box
              component="li"
              key={`gap-after-${items[index - 1]}`}
              aria-hidden
              sx={{ ...linkSx, color: 'text.secondary' }}
            >
              …
            </Box>
          ) : (
            <li key={item}>
              <Box
                component={RouterLink}
                to={pathOf(item)}
                onClick={onNavigate}
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                sx={linkSx}
              >
                {item}
              </Box>
            </li>
          ),
        )}
        {page < pageCount && (
          <li>
            <Box component={RouterLink} to={pathOf(page + 1)} onClick={onNavigate} sx={linkSx}>
              Next
            </Box>
          </li>
        )}
      </Box>
    </Box>
  );
}
