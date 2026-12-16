const SHORT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function shortDate(timestamp: string): string {
  return SHORT_DATE.format(new Date(timestamp));
}

export function counted(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

export function pageSuffix(page: number, pageCount: number): string {
  return pageCount > 1 && page <= pageCount ? ` · page ${page} of ${pageCount}` : '';
}
