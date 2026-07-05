export const SHIFT_LIST_KEYWORD = 'משמרות';
export const SHIFT_WRITE_KEYWORD = 'משמרת';

/** Plural keyword — full grid list. Checked before singular (משמרות contains משמרת). */
export function isShiftListKeyword(text: string): boolean {
  return text.includes(SHIFT_LIST_KEYWORD);
}

export function isShiftWriteKeyword(text: string): boolean {
  if (isShiftListKeyword(text)) {
    return false;
  }
  return text.includes(SHIFT_WRITE_KEYWORD);
}

export function containsShiftKeyword(text: string): boolean {
  return isShiftListKeyword(text) || isShiftWriteKeyword(text);
}

export function stripShiftListKeyword(text: string): string {
  return text.replace(new RegExp(SHIFT_LIST_KEYWORD, 'g'), '').trim();
}

export function stripShiftWriteKeyword(text: string): string {
  return text.replace(new RegExp(SHIFT_WRITE_KEYWORD, 'g'), '').trim();
}

/** Question about shifts (who/when) — not an assign/clear write. */
export function looksLikeShiftQuestion(text: string): boolean {
  const t = text.trim();
  if (!t) {
    return false;
  }
  if (/\?/.test(t)) {
    return true;
  }
  if (/^(?:מי|מתי|כמה|איפה|האם)\b/u.test(t)) {
    return true;
  }
  if (/\b(?:מי|מתי)\s+(?:מגיע|בא|אצל|עושה|משמרת|יש)\b/u.test(t)) {
    return true;
  }
  return false;
}
