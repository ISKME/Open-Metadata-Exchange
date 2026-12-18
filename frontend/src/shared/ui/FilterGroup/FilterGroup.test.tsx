import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { FilterGroup } from './FilterGroup';

describe('FilterGroup', () => {
  test('leaves out a group without options, so no legend stands alone', () => {
    render(<FilterGroup legend="Subject area" options={[]} selected={[]} onChange={vi.fn()} />, {
      wrapper: ThemeWrapper,
    });
    expect(screen.queryByRole('group', { name: 'Subject area' })).toBeNull();
  });

  test('ticks a box with the keyboard', async () => {
    const onChange = vi.fn();
    render(
      <FilterGroup
        legend="Subject area"
        options={[{ value: 'Biology', label: 'Biology', count: 2 }]}
        selected={[]}
        onChange={onChange}
      />,
      { wrapper: ThemeWrapper },
    );
    await userEvent.tab();
    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenCalledWith(['Biology']);
  });
});
