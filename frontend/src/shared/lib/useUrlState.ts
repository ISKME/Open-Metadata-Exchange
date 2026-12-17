import { useLocation, useNavigate, type NavigateOptions } from 'react-router';
import { FIRST_PAGE } from '@/shared/config/routes';

interface Paged {
  page: number;
}

// A change of the filters or the sort can leave fewer pages, so it starts again on the first
export function withChange<State extends Paged>(state: State, change: NoInfer<Partial<State>>): State {
  const given = Object.entries(change).filter(([, value]) => value !== undefined);
  return { ...state, page: FIRST_PAGE, ...Object.fromEntries(given) };
}

export function useUrlState<State extends Paged>(stateOf: (search: string) => State, pathOf: (state: State) => string) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = stateOf(search);
  const update = (change: Partial<State>, options?: NavigateOptions) =>
    void navigate(pathOf(withChange(state, change)), options);
  return { state, update };
}
