import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import Typography from '@mui/material/Typography';
import { focusRing, transition } from '@/shared/theme';
import { radius } from '@/shared/theme/tokens';
import { CheckboxIcon } from './CheckboxIcon';
import { toggled, withSelected, type FilterOption } from './filterOptions';

const FIRST_LINE_OFFSET = 2;
const COUNT_LINE_HEIGHT = 1.7;
const COUNT_MIN_WIDTH = 28;

export interface FilterGroupProps {
  legend: string;
  options: FilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function FilterGroup({ legend, options, selected, onChange }: FilterGroupProps) {
  const shown = withSelected(options, selected);
  if (shown.length === 0) return null;
  return (
    <Box component="fieldset" sx={{ border: 0, margin: 0, padding: 0, minInlineSize: 0 }}>
      <Typography component="legend" variant="overline" sx={{ marginBlockEnd: 2, color: 'text.secondary' }}>
        {legend}
      </Typography>
      <FormGroup sx={{ gap: 1 }}>
        {shown.map((option) => (
          <FormControlLabel
            key={option.value}
            control={
              <Checkbox
                checked={selected.includes(option.value)}
                onChange={() => onChange(toggled(selected, option.value))}
                icon={<CheckboxIcon checked={false} />}
                checkedIcon={<CheckboxIcon checked />}
                sx={{
                  padding: 0,
                  marginBlockStart: `${FIRST_LINE_OFFSET}px`,
                  '&.Mui-focusVisible': { outline: 'none' },
                }}
              />
            }
            label={
              <Box component="span" sx={{ display: 'flex', alignItems: 'flex-start', gap: 3 }}>
                <Box component="span" sx={{ flex: 1, overflowWrap: 'anywhere' }}>
                  {option.label}
                </Box>
                <Box
                  component="span"
                  sx={(theme) => ({
                    flexShrink: 0,
                    minInlineSize: COUNT_MIN_WIDTH,
                    paddingInline: 2,
                    borderRadius: `${radius.full}px`,
                    backgroundColor: theme.palette.ome.surfaceMuted,
                    color: theme.palette.ome.textMuted,
                    textAlign: 'center',
                    ...theme.typography.body2,
                    lineHeight: COUNT_LINE_HEIGHT,
                  })}
                >
                  {option.count}
                </Box>
              </Box>
            }
            sx={(theme) => ({
              alignItems: 'flex-start',
              gap: 3,
              margin: 0,
              paddingBlock: 2,
              paddingInline: 2,
              borderRadius: `${radius.md}px`,
              transition: transition(['background-color']),
              '&:hover': { backgroundColor: theme.palette.ome.surfaceMuted },
              '& .MuiFormControlLabel-label': { flex: 1, ...theme.typography.body1 },
              '&:has(.Mui-focusVisible)': focusRing,
            })}
          />
        ))}
      </FormGroup>
    </Box>
  );
}
