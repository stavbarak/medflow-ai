import {
  listDateMatchesInText,
  parseAppointmentWhenFromMatch,
  parseRelativeCalendarDayFromText,
} from './appointment-datetime';
import { parseShiftKindFromText } from './shift-kind';
import type { ShiftQuestionHistory } from './shift-question';

/** Recent thread is about visit shifts (not appointments). */
export function isShiftTopicActive(history: ShiftQuestionHistory): boolean {
  const recent = history.slice(-10);
  return recent.some((t) => {
    const text = t.text;
    if (t.role === 'user') {
      return (
        /\bמשמר(?:ות|ת)\b/u.test(text) ||
        /\b(?:מי|מתי)\s+(?:מגיע|בא)\b/u.test(text) ||
        /\b(?:תגיע|מגיע|תשב)\b/u.test(text)
      );
    }
    return (
      /(?:בבוקר|בצהריים|בערב|בלילה|מחר|היום|בוקר|צהריים|ערב|לילה)/u.test(
        text,
      ) &&
      !/\bתור\b/u.test(text)
    );
  });
}

/** Assign or reassign a visitor without repeating משמרת. */
export function looksLikeShiftWriteFollowUp(text: string): boolean {
  const t = text.trim();
  if (!t) {
    return false;
  }
  if (
    /(?:תשנה|תעדכן|תתקן|שנה|עדכן|תחליף|במקום)\s+(?:את\s+)?(?:זה|אותו|אותה)/u.test(
      t,
    )
  ) {
    return true;
  }
  if (/^ל[\u0590-\u05FF]{2,}(?:\s|$)/u.test(t)) {
    return true;
  }
  if (/(?:^|[\s,])[\u0590-\u05FF]{2,}\s+במקום\s/u.test(t)) {
    return true;
  }
  return false;
}

/** New shift assignment phrasing (not a question). */
export function looksLikeShiftAssignment(text: string): boolean {
  const t = text.trim();
  if (!t || /\?/.test(t)) {
    return false;
  }
  if (/\bמשמר(?:ות|ת)\b/u.test(t)) {
    return true;
  }
  return (
    /(?:^|[\s,])(?:תגיע|מגיע|תשב|תבקר)/u.test(t) &&
    (/(?:בבוקר|בצהריים|בערב|בלילה|מחר|היום|מחרתיים)/u.test(t) ||
      /(?:^|[\s,])(?:ביום|יום|ב)(?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)/u.test(
        t,
      ) ||
      listDateMatchesInText(t).length > 0 ||
      parseShiftKindFromText(t) !== null)
  );
}

/** Extract a visitor first name from a short shift follow-up. */
export function extractShiftVisitorName(text: string): string | null {
  const t = text.trim();
  const patterns = [
    /(?:תשנה|תעדכן|תתקן|שנה|עדכן|תחליף)\s+(?:את\s+)?(?:זה|אותו|אותה)\s+ל([\u0590-\u05FF]{2,})/u,
    /^ל([\u0590-\u05FF]{2,})$/u,
    /במקום\s+[\u0590-\u05FF]+\s+([\u0590-\u05FF]{2,})/u,
    /^([\u0590-\u05FF]{2,})\s+במקום/u,
    /(?:^|[\s,])([\u0590-\u05FF]{2,})\s+תגיע/u,
    /([\u0590-\u05FF]{2,})\s+תגיע/u,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m?.[1]?.trim()) {
      return m[1].trim();
    }
  }
  return null;
}

/** Calendar day for a shift write — explicit date beats weekday; history fills gaps. */
export function resolveShiftWriteDay(
  text: string,
  history: ShiftQuestionHistory,
  now = new Date(),
): Date | null {
  const dates = listDateMatchesInText(text);
  if (dates.length > 0) {
    const ref = dates[dates.length - 1]!;
    const when = parseAppointmentWhenFromMatch(
      ref.day,
      ref.month,
      ref.yearRaw,
      text,
      now,
    );
    return new Date(when.dateTime);
  }

  const relative = parseRelativeCalendarDayFromText(text, now);
  if (relative) {
    return relative;
  }

  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (!turn?.text) {
      continue;
    }
    const histDates = listDateMatchesInText(turn.text);
    if (histDates.length > 0) {
      const ref = histDates[histDates.length - 1]!;
      const when = parseAppointmentWhenFromMatch(
        ref.day,
        ref.month,
        ref.yearRaw,
        turn.text,
        now,
      );
      return new Date(when.dateTime);
    }
    const histRelative = parseRelativeCalendarDayFromText(turn.text, now);
    if (histRelative) {
      return histRelative;
    }
  }

  return null;
}

/** Shift block for a write — current message, then any recent turn (user or bot). */
export function resolveShiftWriteBlock(
  text: string,
  history: ShiftQuestionHistory,
): ReturnType<typeof parseShiftKindFromText> {
  const fromText = parseShiftKindFromText(text);
  if (fromText) {
    return fromText;
  }
  for (let i = history.length - 1; i >= 0; i--) {
    const fromHistory = parseShiftKindFromText(history[i]?.text ?? '');
    if (fromHistory) {
      return fromHistory;
    }
  }
  return null;
}
