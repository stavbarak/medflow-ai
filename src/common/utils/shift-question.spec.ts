import {
  formatShiftQuestionAnswer,
  looksLikeShiftQuestion,
  resolveShiftQuestionBlock,
  resolveShiftQuestionDay,
} from './shift-question';
import { jerusalemTodayStart, parseRelativeCalendarDayFromText } from './appointment-datetime';

describe('shift-question', () => {
  const sundayMorning = new Date('2026-07-05T08:00:00+03:00');

  it('resolves מחר before history היום', () => {
    const day = resolveShiftQuestionDay(
      'מי מגיע מחר בבוקר?',
      [{ role: 'user', text: 'משמרת - מי מגיע היום?' }],
      sundayMorning,
    );
    const tomorrow = parseRelativeCalendarDayFromText('מחר', sundayMorning)!;
    expect(day.getTime()).toBe(tomorrow.getTime());
  });

  it('inherits היום from user history for block follow-up', () => {
    const day = resolveShiftQuestionDay(
      'ובצהריים?',
      [{ role: 'user', text: 'משמרת - מי מגיע היום?' }],
      sundayMorning,
    );
    expect(day.getTime()).toBe(jerusalemTodayStart(sundayMorning).getTime());
  });

  it('formats without comma after היום/מחר', () => {
    const now = sundayMorning;
    const today = jerusalemTodayStart(now);
    const text = formatShiftQuestionAnswer({
      day: today,
      now,
      block: 'morning',
      visitors: { morning: 'שרהלה' },
    });
    expect(text).toBe('היום בבוקר שרהלה');
    expect(text).not.toContain('היום,');
  });

  it('detects shift questions', () => {
    expect(looksLikeShiftQuestion('מי מגיע מחר בבוקר?')).toBe(true);
    expect(looksLikeShiftQuestion('סתיו בוקר מחר')).toBe(false);
  });

  it('parses block follow-up', () => {
    expect(resolveShiftQuestionBlock('ובצהריים?', [])).toBe('afternoon');
  });
});
