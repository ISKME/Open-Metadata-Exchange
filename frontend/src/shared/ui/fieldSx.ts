import { targetSize } from '@/shared/theme/tokens';

export const oneLineFieldSx = {
  minBlockSize: targetSize,
  '& .MuiOutlinedInput-input, & .MuiNativeSelect-select': { paddingBlock: 1 },
} as const;
