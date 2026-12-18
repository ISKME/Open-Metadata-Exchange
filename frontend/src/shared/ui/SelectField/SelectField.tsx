import Check from '@mui/icons-material/Check';
import MenuItem from '@mui/material/MenuItem';
import OutlinedInput from '@mui/material/OutlinedInput';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId } from 'react';
import { oneLineFieldSx } from '../fieldSx';
import { menuProps } from '../menuProps';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export function withValue(options: SelectOption<string>[], value: string): SelectOption<string>[] {
  if (options.some((option) => option.value === value)) return options;
  return [...options, { value, label: value }];
}

export interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  labelBeside?: boolean;
}

// A listbox and not a native select: the browser draws the menu of a native one, so it cannot open under the
// field with the motion of the other menus
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  labelBeside = false,
}: SelectFieldProps<T>) {
  const labelId = useId();
  const chosen = (picked: string) => options.find((option) => option.value === picked)?.value ?? value;

  return (
    <Stack
      direction={labelBeside ? 'row' : 'column'}
      spacing={labelBeside ? 3 : 1}
      sx={{ alignItems: labelBeside ? 'center' : 'stretch' }}
    >
      <Typography
        id={labelId}
        variant={labelBeside ? 'body2' : 'overline'}
        color={labelBeside ? 'text.secondary' : 'text.primary'}
        sx={{ flexShrink: 0 }}
      >
        {label}
      </Typography>
      <Select
        labelId={labelId}
        value={value}
        displayEmpty
        renderValue={(picked) => options.find((option) => option.value === picked)?.label ?? picked}
        onChange={(event) => onChange(chosen(event.target.value))}
        input={<OutlinedInput sx={oneLineFieldSx} />}
        MenuProps={menuProps}
      >
        {options.map((option) => (
          <MenuItem key={option.value} value={option.value} sx={{ justifyContent: 'space-between', gap: 4 }}>
            {option.label}
            {/* The colour is not the only sign of the chosen option (WCAG 1.4.1) */}
            {option.value === value && <Check aria-hidden fontSize="small" />}
          </MenuItem>
        ))}
      </Select>
    </Stack>
  );
}
