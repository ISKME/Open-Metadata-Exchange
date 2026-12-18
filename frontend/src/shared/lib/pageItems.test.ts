import { pageItems } from './pageItems';

describe('pageItems', () => {
  test.each([
    [1, 1, [1]],
    [1, 3, [1, 2, 3]],
    [1, 10, [1, 2, 'gap', 10]],
    [5, 10, [1, 'gap', 4, 5, 6, 'gap', 10]],
    [10, 10, [1, 'gap', 9, 10]],
    [3, 5, [1, 2, 3, 4, 5]],
  ])('page %i of %i shows %o', (page, pageCount, items) => {
    expect(pageItems(page, pageCount)).toEqual(items);
  });
});
