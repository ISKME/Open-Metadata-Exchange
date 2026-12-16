import { toggled, withSelected } from './filterOptions';

test.each([
  [[], 'ome.openstax', ['ome.openstax']],
  [['ome.odisee'], 'ome.openstax', ['ome.odisee', 'ome.openstax']],
  [['ome.odisee', 'ome.openstax'], 'ome.odisee', ['ome.openstax']],
])('toggled(%o, %s) is %o', (selected, value, result) => {
  expect(toggled(selected, value)).toEqual(result);
});

describe('withSelected', () => {
  const openstax = { value: 'ome.openstax', label: 'OpenStax', count: 2 };

  test('adds a selected value the node does not know, with no results', () => {
    expect(withSelected([openstax], ['ome.openstax', 'ome.gone'])).toEqual([
      openstax,
      { value: 'ome.gone', label: 'ome.gone', count: 0 },
    ]);
  });

  test('keeps the options of the node as they are', () => {
    expect(withSelected([openstax], [])).toEqual([openstax]);
  });
});
