import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import { useNodeLibrary } from '@/entities/channel/api/useChannels';
import { biology } from '@/entities/resource/model/fixtures';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { useSaveResource } from '../api/useSaveResource';
import type { SaveState } from '../model/saveState';
import { stateAfterError } from '../model/saveState';
import { SaveButton } from './SaveButton';

vi.mock('../api/useSaveResource', () => ({ useSaveResource: vi.fn() }));
vi.mock('@/entities/channel/api/useChannels', () => ({ useNodeLibrary: vi.fn() }));

beforeEach(() => {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: { name: 'Odisee', channel: 'ome.odisee' } } as ReturnType<
    typeof useNodeLibrary
  >);
});

function inState(state: SaveState, save = vi.fn()) {
  vi.mocked(useSaveResource).mockReturnValue({ state, save });
  render(<SaveButton resource={biology} />, { wrapper: ThemeWrapper });
  return save;
}

test('a resource of the channel this node shares in has no Save', () => {
  vi.mocked(useNodeLibrary).mockReturnValue({
    data: { name: 'OpenStax College', channel: biology.channel },
  } as ReturnType<typeof useNodeLibrary>);
  inState({ kind: 'idle' });
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText(/^Your library/)).toBeTruthy();
});

test('a save that started stays when the node library then names its channel', () => {
  vi.mocked(useNodeLibrary).mockReturnValue({
    data: { name: 'OpenStax College', channel: biology.channel },
  } as ReturnType<typeof useNodeLibrary>);
  inState({ kind: 'saving' });
  expect(screen.getByRole('button', { name: 'Saving…: Biology 2e' })).toBeTruthy();
});

test('Save is named with the title of its resource and saves it', async () => {
  const save = inState({ kind: 'idle' });
  await userEvent.click(screen.getByRole('button', { name: 'Save to My Library: Biology 2e' }));
  expect(save).toHaveBeenCalledOnce();
});

test('while saving the button says so, cannot be pressed again and keeps the focus', async () => {
  const save = inState({ kind: 'saving' });
  const button = screen.getByRole('button', { name: 'Saving…: Biology 2e' });
  expect(button.getAttribute('aria-disabled')).toBe('true');
  await userEvent.click(button);
  expect(save).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(button);
});

test('a saved resource links to its item in the library, in a new tab', () => {
  inState({ kind: 'saved', cmsUrl: 'https://dspace.example/items/1' });
  const link = screen.getByRole('link', { name: /^Saved/ });
  expect(link.getAttribute('href')).toBe('https://dspace.example/items/1');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.className).toMatch(/MuiButton-contained/);
  expect(screen.queryByRole('button')).toBeNull();
});

test('a saved resource without an address says Saved, out of the Tab order and not as a button', () => {
  inState({ kind: 'saved', cmsUrl: null });
  const saved = screen.getByText('Saved');
  expect(saved.getAttribute('tabindex')).toBe('-1');
  expect(saved.className).toMatch(/MuiButton-contained/);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
});

function rendersThroughSave(after: SaveState) {
  let state: SaveState = { kind: 'idle' };
  vi.mocked(useSaveResource).mockImplementation(() => ({ state, save: () => undefined }));
  const view = render(<SaveButton resource={biology} />, { wrapper: ThemeWrapper });
  return {
    press: () => userEvent.click(screen.getByRole('button')),
    finish: () => {
      state = after;
      view.rerender(<SaveButton resource={biology} />);
    },
  };
}

test.each([
  ['a link to the item', { kind: 'saved', cmsUrl: 'https://dspace.example/items/1' }, 'link'],
  ['Saved', { kind: 'saved', cmsUrl: null }, null],
  ['the reason', stateAfterError(new ApiError('501', { kind: 'http', status: 501, body: null })), 'alert'],
] as const)('after a press, focus moves to %s once the button is gone', async (_what, after, role) => {
  const { press, finish } = rendersThroughSave(after);
  await press();
  finish();
  const result = role ? screen.getByRole(role) : screen.getByText('Saved');
  expect(document.activeElement).toBe(result);
});

test('a row that is saved from the start leaves the focus where it is', () => {
  inState({ kind: 'saved', cmsUrl: null });
  expect(document.activeElement).toBe(document.body);
});

test('a failure that can be tried again says why and offers Try again', async () => {
  const save = inState({ kind: 'failed', message: 'Saving failed. Try again.', canRetry: true });
  expect(screen.getByRole('alert').textContent).toBe('Saving failed. Try again.');
  await userEvent.click(screen.getByRole('button', { name: 'Try again: Biology 2e' }));
  expect(save).toHaveBeenCalledOnce();
});

test('a failure that a retry cannot fix only says why', () => {
  inState(stateAfterError(new ApiError('501', { kind: 'http', status: 501, body: null })));
  expect(screen.getByRole('alert').textContent).toBe('This node cannot save resources to a library.');
  expect(screen.queryByRole('button')).toBeNull();
});
