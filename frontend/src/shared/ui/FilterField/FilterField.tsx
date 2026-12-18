import FilterAltOutlined from '@mui/icons-material/FilterAltOutlined';
import InputAdornment from '@mui/material/InputAdornment';
import OutlinedInput from '@mui/material/OutlinedInput';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId } from 'react';
import { oneLineFieldSx } from '../fieldSx';

export interface FilterFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}

export function FilterField({ label, value, placeholder, onChange }: FilterFieldProps) {
  const id = useId();
  return (
    <Stack spacing={1}>
      <Typography component="label" htmlFor={id} variant="overline">
        {label}
      </Typography>
      <OutlinedInput
        id={id}
        sx={oneLineFieldSx}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        startAdornment={
          <InputAdornment position="start">
            <FilterAltOutlined fontSize="small" aria-hidden />
          </InputAdornment>
        }
      />
    </Stack>
  );
}
