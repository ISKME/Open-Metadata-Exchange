import { useLocation, useNavigate, type NavigateOptions } from 'react-router';
import { FIRST_PAGE } from '@/shared/config/routes';

interface Paged {
  page: number;
}

// A change of the filters or the sort can leave fewer pages, so it starts again on the first
export function withChange<State extends Paged>(state: State, change: Partial<State>): State {
  return { ...state, page: FIRST_PAGE, ...change };
}

export function useUrlState<State extends Paged>(stateOf: (search: string) => State, pathOf: (state: State) => string) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = stateOf(search);
  const go = (next: State, options?: NavigateOptions) => void navigate(pathOf(next), options);
  const update = (change: Partial<State>, options?: NavigateOptions) => go(withChange(state, change), options);
  return { state, go, update };
}
