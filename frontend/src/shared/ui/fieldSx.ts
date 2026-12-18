import { targetSize } from '@/shared/theme/tokens';

export const oneLineFieldSx = {
  minBlockSize: targetSize,
  '& .MuiOutlinedInput-input': { paddingBlock: 1 },
} as const;
