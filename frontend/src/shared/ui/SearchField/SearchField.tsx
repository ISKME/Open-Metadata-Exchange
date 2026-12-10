import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import OutlinedInput from '@mui/material/OutlinedInput';
import Stack from '@mui/material/Stack';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';

export interface SearchFieldProps {
  label: string;
  onSearch: (query: string) => void;
  query?: string;
  placeholder?: string;
}

// onSearch gets the trimmed query, also an empty one: that clears the search.
// Built from its parts and not with TextField, because TextField also brings Select, Menu and
// Modal into the first page.
export function SearchField({ label, onSearch, query = '', placeholder }: SearchFieldProps) {
  const id = useId();
  const [text, setText] = useState(query);
  const [shownQuery, setShownQuery] = useState(query);
  // Set during render and not with a key, so the field keeps focus after a search
  if (query !== shownQuery) {
    setShownQuery(query);
    setText(query);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(text.trim());
  }

  return (
    <Stack component="form" role="search" direction="row" spacing={2} onSubmit={submit}>
      <FormControl size="small" fullWidth>
        <InputLabel htmlFor={id}>{label}</InputLabel>
        <OutlinedInput
          id={id}
          type="search"
          label={label}
          placeholder={placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          fullWidth
        />
      </FormControl>
      <Button type="submit">Search</Button>
    </Stack>
  );
}
