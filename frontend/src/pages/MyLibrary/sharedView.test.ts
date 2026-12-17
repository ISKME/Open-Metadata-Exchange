import { openstax } from '@/entities/channel/model/fixtures';
import { biology, resultOf } from '@/entities/resource/model/fixtures';
import { sharedViewOf } from './sharedView';

const library = { name: 'OpenStax College', channel: 'ome.openstax' };

test('a library whose channel is not in the answer has a missing channel', () => {
  expect(sharedViewOf({ ...library, channel: 'ome.gone' }, resultOf([biology]), [openstax])).toEqual({
    kind: 'missing',
  });
});

test('lists what the library shares, with the total of its channel and its library page', () => {
  expect(sharedViewOf(library, resultOf([biology]), [openstax])).toEqual({
    kind: 'listed',
    channelName: 'OpenStax',
    libraryPage: 'OpenStax',
    total: 2,
  });
});

test('without the channels of the node there is no total and no library page', () => {
  expect(sharedViewOf(library, resultOf([biology]), undefined)).toEqual({
    kind: 'listed',
    channelName: 'OpenStax',
    libraryPage: null,
    total: null,
  });
});

test('a channel without resources is empty, and links its library page only when it names one', () => {
  expect(sharedViewOf(library, resultOf([]), [openstax])).toMatchObject({ kind: 'empty', libraryPage: 'OpenStax' });
  expect(sharedViewOf(library, resultOf([]), [{ ...openstax, library: ' ' }])).toMatchObject({
    kind: 'empty',
    libraryPage: null,
  });
});
