import { filterOptions, toggled } from './ChannelFilter';

test.each([
  [[], 'ome.openstax', ['ome.openstax']],
  [['ome.odisee'], 'ome.openstax', ['ome.odisee', 'ome.openstax']],
  [['ome.odisee', 'ome.openstax'], 'ome.odisee', ['ome.openstax']],
])('toggled(%o, %s) is %o', (selected, slug, result) => {
  expect(toggled(selected, slug)).toEqual(result);
});

describe('filterOptions', () => {
  const openstax = { slug: 'ome.openstax', name: 'OpenStax', count: 2 };

  test('adds a selected channel the node does not know, with no results', () => {
    expect(filterOptions([openstax], ['ome.openstax', 'ome.gone'])).toEqual([
      openstax,
      { slug: 'ome.gone', name: '', count: 0 },
    ]);
  });

  test('keeps the channels of the node as they are', () => {
    expect(filterOptions([openstax], [])).toEqual([openstax]);
  });
});
