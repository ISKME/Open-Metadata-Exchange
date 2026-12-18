import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

export async function chooseOption(select: HTMLElement, option: string) {
  await userEvent.click(select);
  await userEvent.click(await screen.findByRole('option', { name: option }));
}
