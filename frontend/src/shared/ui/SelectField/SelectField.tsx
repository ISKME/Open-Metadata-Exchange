import NativeSelect from '@mui/material/NativeSelect';
import OutlinedInput from '@mui/material/OutlinedInput';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId } from 'react';
import { oneLineFieldSx } from '../fieldSx';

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
}

export function SelectField<T extends string>({ label, value, options, onChange }: SelectFieldProps<T>) {
  const id = useId();
  const chosen = (picked: string) => options.find((option) => option.value === picked)?.value ?? value;

  return (
    <Stack spacing={1}>
      <Typography component="label" htmlFor={id} variant="overline">
        {label}
      </Typography>
      <NativeSelect
        id={id}
        value={value}
        onChange={(event) => onChange(chosen(event.target.value))}
        input={<OutlinedInput sx={oneLineFieldSx} />}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </Stack>
  );
}
