import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { biology, biologyItem } from '../model/fixtures';
import { ResourceRow } from './ResourceRow';

function renderRow(isNew?: boolean) {
  render(
    <MemoryRouter>
      <ResourceRow
        resource={{ ...biology, subjects: ['cell biology'] }}
        channelName="OpenStax"
        tile={null}
        isNew={isNew}
      />
    </MemoryRouter>,
    { wrapper: ThemeWrapper },
  );
}

describe('ResourceRow', () => {
  test('leaves the abstract to the page of the resource', () => {
    renderRow();
    expect(screen.getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
    expect(screen.queryByText(biologyItem.abstract)).toBeNull();
  });

  test('starts each subject with a capital', () => {
    renderRow();
    expect(screen.getByRole('list', { name: 'Subjects' }).textContent).toBe('Cell biology');
  });

  test('says New only when it is new', () => {
    renderRow(true);
    expect(screen.getByText('New')).toBeTruthy();
  });

  test('says nothing about new by default', () => {
    renderRow();
    expect(screen.queryByText('New')).toBeNull();
  });
});
