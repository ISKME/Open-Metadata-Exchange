import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import Typography from '@mui/material/Typography';
import { toggled, withSelected, type FilterOption } from './filterOptions';

export interface FilterGroupProps {
  legend: string;
  options: FilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function FilterGroup({ legend, options, selected, onChange }: FilterGroupProps) {
  return (
    <Box component="fieldset" sx={{ border: 0, margin: 0, padding: 0, minInlineSize: 0 }}>
      <Typography component="legend" variant="subtitle1" sx={{ marginBlockEnd: 1 }}>
        {legend}
      </Typography>
      <FormGroup>
        {withSelected(options, selected).map((option) => (
          <FormControlLabel
            key={option.value}
            control={
              <Checkbox
                checked={selected.includes(option.value)}
                onChange={() => onChange(toggled(selected, option.value))}
              />
            }
            label={
              <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 3 }}>
                <span>{option.label}</span>
                <Typography component="span" variant="body2" color="text.secondary">
                  {option.count}
                </Typography>
              </Box>
            }
            sx={{ marginInlineEnd: 0, '& .MuiFormControlLabel-label': { flexGrow: 1 } }}
          />
        ))}
      </FormGroup>
    </Box>
  );
}
