import {
  looksLikeCancelAll,
  parseCancelPickIndices,
  resolveCancelPickIndices,
} from './cancel-pick';

describe('cancel-pick', () => {
  it('detects delete both', () => {
    expect(looksLikeCancelAll('תמחק את שניהם')).toBe(true);
    expect(looksLikeCancelAll('כולם')).toBe(true);
  });

  it('resolves all indices', () => {
    expect(resolveCancelPickIndices('תמחק את שניהם', 2)).toBe('all');
  });

  it('parses numeric picks', () => {
    expect(parseCancelPickIndices('1', 3)).toEqual([1]);
    expect(parseCancelPickIndices('1 ו 2', 3)).toEqual([1, 2]);
  });
});
