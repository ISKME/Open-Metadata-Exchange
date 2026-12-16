import Close from '@mui/icons-material/Close';
import Chip from '@mui/material/Chip';

export interface ActiveFilterProps {
  label: string;
  onRemove: () => void;
}

export function ActiveFilter({ label, onRemove }: ActiveFilterProps) {
  return (
    <Chip
      label={label}
      onClick={onRemove}
      onDelete={onRemove}
      deleteIcon={<Close aria-hidden />}
      aria-label={`Remove filter ${label}`}
      sx={(theme) => ({
        backgroundColor: theme.palette.ome.brandTint,
        color: theme.palette.ome.textBrand,
        '& .MuiChip-deleteIcon': { color: theme.palette.ome.textBrand, fontSize: theme.typography.body2.fontSize },
      })}
    />
  );
}
