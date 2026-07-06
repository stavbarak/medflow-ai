import { ShiftKind } from '@prisma/client';
import {
  jerusalemDateKey,
  jerusalemTodayStart,
  listDateMatchesInText,
  parseAppointmentWhenFromMatch,
  parseRelativeCalendarDayFromText,
} from './appointment-datetime';
import { parseShiftKindFromText, shiftKindHebrew } from './shift-kind';

export type ShiftQuestionHistory = { role: string; text: string }[];

const WEEKDAY_IN_TEXT =
  /(?:^|[\s,])(?:ביום|יום|וביום)\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?:[\s,?]|$)/u;

/** Resolve which calendar day the user is asking about (Jerusalem). */
export function resolveShiftQuestionDay(
  question: string,
  history: ShiftQuestionHistory,
  now = new Date(),
): Date {
  const todayStart = jerusalemTodayStart(now);

  if (/מחר/u.test(question)) {
    return parseRelativeCalendarDayFromText('מחר', now) ?? todayStart;
  }
  if (/אתמול/u.test(question)) {
    return parseRelativeCalendarDayFromText('אתמול', now) ?? todayStart;
  }
  if (/היום/u.test(question)) {
    return todayStart;
  }
  if (WEEKDAY_IN_TEXT.test(question)) {
    const weekday = parseRelativeCalendarDayFromText(question, now);
    if (weekday) {
      return weekday;
    }
  }
  const dates = listDateMatchesInText(question);
  if (dates.length > 0) {
    const ref = dates[dates.length - 1]!;
    const when = parseAppointmentWhenFromMatch(
      ref.day,
      ref.month,
      ref.yearRaw,
      question,
      now,
    );
    return new Date(when.dateTime);
  }

  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (!turn?.text) {
      continue;
    }
    const t = turn.text;
    if (/מחר/u.test(t)) {
      return parseRelativeCalendarDayFromText('מחר', now) ?? todayStart;
    }
    if (/היום/u.test(t)) {
      return todayStart;
    }
    if (WEEKDAY_IN_TEXT.test(t)) {
      const weekday = parseRelativeCalendarDayFromText(t, now);
      if (weekday) {
        return weekday;
      }
    }
    const histDates = listDateMatchesInText(t);
    if (histDates.length > 0) {
      const ref = histDates[histDates.length - 1]!;
      const when = parseAppointmentWhenFromMatch(
        ref.day,
        ref.month,
        ref.yearRaw,
        t,
        now,
      );
      return new Date(when.dateTime);
    }
  }

  return todayStart;
}

export function resolveShiftQuestionBlock(
  question: string,
  history: ShiftQuestionHistory,
): ShiftKind | 'all' {
  const fromQuestion = parseShiftKindFromText(question);
  if (fromQuestion) {
    return fromQuestion;
  }
  for (let i = history.length - 1; i >= 0; i--) {
    const fromHistory = parseShiftKindFromText(history[i]?.text ?? '');
    if (fromHistory) {
      return fromHistory;
    }
  }
  return 'all';
}

export function joinHebrewClauses(clauses: string[]): string {
  const parts = clauses.filter(Boolean);
  if (parts.length === 0) {
    return '';
  }
  if (parts.length === 1) {
    return parts[0]!;
  }
  if (parts.length === 2) {
    return `${parts[0]} ו${parts[1]}`;
  }
  return `${parts.slice(0, -1).join(', ')} ו${parts[parts.length - 1]}`;
}

function dayIntro(day: Date, now: Date): string {
  const todayKey = jerusalemDateKey(jerusalemTodayStart(now));
  const tomorrow = parseRelativeCalendarDayFromText('מחר', now);
  const dayKey = jerusalemDateKey(day);
  if (dayKey === todayKey) {
    return 'היום';
  }
  if (tomorrow && dayKey === jerusalemDateKey(tomorrow)) {
    return 'מחר';
  }
  return '';
}

export function formatShiftBlockClause(
  kind: ShiftKind,
  visitor: string | null,
): string {
  const block = `ב${shiftKindHebrew(kind)}`;
  if (!visitor) {
    return `${block} לא מגיע אף אחד`;
  }
  return `${block} ${visitor}`;
}

export function formatShiftQuestionAnswer(opts: {
  day: Date;
  now: Date;
  block: ShiftKind | 'all';
  visitors: Partial<Record<ShiftKind, string | null>>;
}): string {
  const intro = dayIntro(opts.day, opts.now);

  const phrase = (clause: string) =>
    intro ? `${intro} ${clause}` : clause;

  if (opts.block !== 'all') {
    const visitor = opts.visitors[opts.block] ?? null;
    return phrase(formatShiftBlockClause(opts.block, visitor));
  }

  const clauses = (
    ['morning', 'afternoon', 'evening', 'night'] as ShiftKind[]
  )
    .map((kind) => {
      const visitor = opts.visitors[kind] ?? null;
      return visitor ? formatShiftBlockClause(kind, visitor) : null;
    })
    .filter((c): c is string => c != null);

  if (clauses.length === 0) {
    return phrase('אין משמרות');
  }
  return phrase(joinHebrewClauses(clauses));
}

/** Shift question without משמרת — e.g. follow-up "ובצהריים?" after a shift thread. */
export function isShiftTopicFollowUp(
  question: string,
  history: ShiftQuestionHistory,
): boolean {
  if (!looksLikeShiftQuestion(question)) {
    return false;
  }
  const recent = history.slice(-8);
  return recent.some(
    (t) =>
      t.role === 'user' &&
      (/\bמשמר(?:ות|ת)\b/u.test(t.text) ||
        /\b(?:מי|מתי)\s+(?:מגיע|בא)\b/u.test(t.text) ||
        /\b(?:בוקר|צהריים|ערב|לילה)\b/u.test(t.text)),
  );
}

export function looksLikeShiftQuestion(text: string): boolean {
  const t = text.trim();
  if (!t) {
    return false;
  }
  if (/^(?:ו|אז|אבל)?\s*(?:ב|בבוקר|בצהריים|בערב|בלילה)\s*\??$/u.test(t)) {
    return true;
  }
  if (/^(?:ו)?מחר\s*\??$/u.test(t) || /^וביום\s+/u.test(t)) {
    return true;
  }
  if (/(?:^|[\s,])(?:מי|מתי)\s+(?:מגיע|בא|אצל|יש)/u.test(t)) {
    return true;
  }
  if (/\?/.test(t) && /(?:מחר|היום|בוקר|צהריים|ערב|לילה|מגיע)/u.test(t)) {
    return true;
  }
  return false;
}
