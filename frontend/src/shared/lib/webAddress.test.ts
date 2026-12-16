import { describe, expect, it } from 'vitest';
import { webAddressOf } from './webAddress';

describe('webAddressOf', () => {
  it('keeps a web address only', () => {
    expect(webAddressOf('https://openstax.org/books/biology-2e')).toBe('https://openstax.org/books/biology-2e');
    expect(webAddressOf('http://example.org')).toBe('http://example.org');
    expect(webAddressOf('openstax.org/books/biology-2e')).toBeNull();
    expect(webAddressOf('javascript:alert(1)')).toBeNull();
    expect(webAddressOf('')).toBeNull();
    expect(webAddressOf(null)).toBeNull();
  });
});
