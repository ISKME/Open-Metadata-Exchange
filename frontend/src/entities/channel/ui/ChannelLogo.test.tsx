import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import type { Channel } from '../model/channel';
import { ChannelLogo } from './ChannelLogo';

const odisee: Channel = {
  name: 'Odisee',
  slug: 'ome.odisee',
  library: 'Odisee',
  subjects: [],
  educationLevels: [],
  logo: 'https://node.example/api/imls/demo/odisee.svg',
  numCollections: 2,
  lastModified: '2026-12-01T10:00:00Z',
  subscribed: false,
};

function logoImage(container: HTMLElement): HTMLImageElement | null {
  return container.querySelector('img');
}

function failToLoad(image: HTMLImageElement | null): void {
  if (!image) throw new Error('The logo has no image');
  fireEvent.error(image);
}

test('shows the initials when the logo does not load, and tries a new logo again', () => {
  const { container, rerender } = render(<ChannelLogo channel={odisee} />, { wrapper: ThemeWrapper });
  failToLoad(logoImage(container));

  expect(logoImage(container)).toBeNull();
  expect(screen.getByText('OD')).toBeTruthy();

  rerender(<ChannelLogo channel={{ ...odisee, logo: 'https://node.example/api/imls/demo/new.svg' }} />);
  expect(logoImage(container)?.getAttribute('src')).toBe('https://node.example/api/imls/demo/new.svg');
});

test('a logo has the width and height of its tile, so nothing shifts while it loads', () => {
  const { container } = render(<ChannelLogo channel={odisee} size="lg" />, { wrapper: ThemeWrapper });
  const logo = container.querySelector('img');
  expect(logo?.getAttribute('width')).toBe('64');
  expect(logo?.getAttribute('height')).toBe('64');
});
