import { oapen, openstax } from '@/entities/channel/model/fixtures';
import { findLibrary, isNodeLibrary, libraryMeta, type Library } from './library';

const oapenBooks = { ...oapen, slug: 'ome.oapen_more', name: 'Another OAPEN channel', numCollections: 4 };
const channels = [oapenBooks, openstax, oapen];

describe('findLibrary', () => {
  test('gathers the channels of the library, by name', () => {
    const lookup = findLibrary(channels, 'OAPEN');
    expect(lookup).toEqual({ kind: 'found', library: { name: 'OAPEN', channels: [oapenBooks, oapen] } });
  });

  test('sorts the channels of the library by name, whatever the order of the node', () => {
    const lookup = findLibrary([oapen, openstax, oapenBooks], 'OAPEN');
    expect(lookup).toEqual({ kind: 'found', library: { name: 'OAPEN', channels: [oapenBooks, oapen] } });
  });

  test('moves a channel slug, from an old /microsite link, to the library of that channel', () => {
    expect(findLibrary(channels, 'ome.openstax')).toEqual({ kind: 'moved', name: 'OpenStax' });
  });

  test('knows no library without channels on this node', () => {
    expect(findLibrary(channels, 'Nobody')).toBeNull();
  });

  test('knows no library for a blank name, also when a channel has a blank library', () => {
    const blank = { ...oapen, slug: 'ome.blank', library: '' };
    expect(findLibrary([blank, ...channels], ' ')).toBeNull();
    expect(findLibrary([blank], 'ome.blank')).toBeNull();
  });

  test('every move leads to a library it then finds', () => {
    for (const segment of ['ome.openstax', 'openstax', 'OpenStax ', 'oapen', 'OME.OAPEN_BOOKS']) {
      const match = findLibrary(channels, segment);
      expect(match?.kind).toBe('moved');
      if (match?.kind === 'moved') expect(findLibrary(channels, match.name)?.kind).toBe('found');
    }
  });

  test('moves a name that differs only in case or spaces to the name of the node', () => {
    expect(findLibrary(channels, 'openstax')).toEqual({ kind: 'moved', name: 'OpenStax' });
    expect(findLibrary(channels, 'OpenStax ')).toEqual({ kind: 'moved', name: 'OpenStax' });
    expect(findLibrary(channels, 'OME.OPENSTAX')).toEqual({ kind: 'moved', name: 'OpenStax' });
  });
});

test('libraryMeta counts the channels and their resources', () => {
  expect(libraryMeta({ name: 'OAPEN', channels: [oapenBooks, oapen] })).toBe(
    `2 channels · ${oapenBooks.numCollections + oapen.numCollections} resources`,
  );
});

describe('isNodeLibrary', () => {
  const library: Library = { name: 'OpenStax', channels: [openstax, oapen] };

  test('is true when one of its channels is the channel of this node', () => {
    expect(isNodeLibrary(library, { name: 'Another name', channel: oapen.slug })).toBe(true);
  });

  test('is false for another channel, or while the node library is unknown', () => {
    expect(isNodeLibrary(library, { name: 'OpenStax', channel: 'ome.odisee' })).toBe(false);
    expect(isNodeLibrary(library, undefined)).toBe(false);
  });
});
