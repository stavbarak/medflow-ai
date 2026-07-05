import {
  looksLikeShiftQuestion,
  containsShiftKeyword,
  isShiftListKeyword,
  isShiftWriteKeyword,
} from './shift-keyword';

describe('shift-keyword', () => {
  it('detects list before write substring', () => {
    expect(isShiftListKeyword('משמרות')).toBe(true);
    expect(isShiftWriteKeyword('משמרות')).toBe(false);
    expect(isShiftWriteKeyword('משמרת, סתיו בוקר מחר')).toBe(true);
  });

  it('contains either keyword', () => {
    expect(containsShiftKeyword('חנטריש משמרות')).toBe(true);
    expect(containsShiftKeyword('משמרת ערב')).toBe(true);
    expect(containsShiftKeyword('יש תור')).toBe(false);
  });

  it('detects shift questions vs assigns', () => {
    expect(looksLikeShiftQuestion('מי מגיע היום?')).toBe(true);
    expect(looksLikeShiftQuestion('סתיו בוקר מחר')).toBe(false);
  });
});
