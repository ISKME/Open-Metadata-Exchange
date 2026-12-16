import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../Button/Button';

export interface SearchFieldProps {
  label: string;
  onSearch: (query: string) => void;
  query?: string;
  placeholder?: string;
}

// onSearch gets the trimmed query, also an empty one: that clears the search.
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
      <TextField
        id={id}
        type="search"
        label={label}
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        size="small"
        fullWidth
      />
      <Button type="submit">Search</Button>
    </Stack>
  );
}
