import Skeleton from '@mui/material/Skeleton';
import { radius, targetSize, tileSize } from '@/shared/theme/tokens';
import { ListRow } from '../ListRow/ListRow';
import { RowList } from '../RowList/RowList';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden';

const BUTTON_WIDTH = 104;

export interface LoadingRowsProps {
  title: string;
  rows: number;
  lines: number;
}

export function LoadingRows({ title, rows, lines }: LoadingRowsProps) {
  const rowKeys = Array.from({ length: rows }, (_, index) => index);
  const lineKeys = Array.from({ length: lines }, (_, index) => index);
  return (
    <div role="status">
      <VisuallyHidden>{title}</VisuallyHidden>
      <RowList aria-hidden>
        {rowKeys.map((row) => (
          <li key={row}>
            <ListRow
              tile={<Skeleton variant="rounded" width={tileSize.sm} height={tileSize.sm} />}
              action={
                <Skeleton
                  variant="rounded"
                  width={BUTTON_WIDTH}
                  height={targetSize}
                  sx={{ borderRadius: `${radius.md}px` }}
                />
              }
            >
              <Skeleton variant="text" width="60%" sx={{ typography: 'h3' }} />
              {lineKeys.map((line) => (
                <Skeleton key={line} variant="text" width="40%" sx={{ typography: 'body2' }} />
              ))}
            </ListRow>
          </li>
        ))}
      </RowList>
    </div>
  );
}
