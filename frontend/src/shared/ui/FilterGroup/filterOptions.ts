export interface FilterOption {
  value: string;
  label: string;
  count: number;
}

export function toggled(selected: string[], value: string): string[] {
  return selected.includes(value) ? selected.filter((other) => other !== value) : [...selected, value];
}

export function withSelected(options: FilterOption[], selected: string[]): FilterOption[] {
  const known = new Set(options.map(({ value }) => value));
  const unknown = selected.filter((value) => !known.has(value)).map((value) => ({ value, label: value, count: 0 }));
  return [...options, ...unknown];
}
