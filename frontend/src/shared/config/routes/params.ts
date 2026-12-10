export const FIRST_PAGE = 1;

const PAGE = 'page';

export function withPage(params: URLSearchParams, page: number): URLSearchParams {
  if (page > FIRST_PAGE) params.set(PAGE, String(page));
  return params;
}

export function pageOf(params: URLSearchParams): number {
  const page = Number(params.get(PAGE));
  return Number.isInteger(page) && page > FIRST_PAGE ? page : FIRST_PAGE;
}

export function oneOf<T extends string>(options: readonly T[], value: string | null, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

export function withSearch(path: string, search: string): string {
  return search ? `${path}?${search}` : path;
}
