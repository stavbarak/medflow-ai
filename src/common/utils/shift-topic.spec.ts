import {
  extractShiftVisitorName,
  isShiftTopicActive,
  looksLikeShiftAssignment,
  looksLikeShiftWriteFollowUp,
  resolveShiftWriteBlock,
  resolveShiftWriteDay,
} from './shift-topic';
import { jerusalemTodayStart, parseRelativeCalendarDayFromText } from './appointment-datetime';

describe('shift-topic', () => {
  const sundayMorning = new Date('2026-07-05T08:00:00+03:00');

  it('detects active shift thread from bot answer', () => {
    expect(
      isShiftTopicActive([
        { role: 'user', text: 'משמרת - מי מגיע מחר בבוקר?' },
        { role: 'assistant', text: 'מחר בבוקר רחלי' },
      ]),
    ).toBe(true);
  });

  it('detects shift write follow-up', () => {
    expect(looksLikeShiftWriteFollowUp('תשנה את זה למוישי')).toBe(true);
  });

  it('extracts visitor from follow-up', () => {
    expect(extractShiftVisitorName('תשנה את זה למוישי')).toBe('מוישי');
  });

  it('inherits day and block from history for follow-up', () => {
    const history = [
      { role: 'user', text: 'משמרת - מי מגיע מחר בבוקר?' },
      { role: 'assistant', text: 'מחר בבוקר רחלי' },
    ];
    const tomorrow = parseRelativeCalendarDayFromText('מחר', sundayMorning)!;
    expect(resolveShiftWriteDay('תשנה את זה למוישי', history, sundayMorning)?.getTime()).toBe(
      tomorrow.getTime(),
    );
    expect(resolveShiftWriteBlock('תשנה את זה למוישי', history)).toBe('morning');
  });

  it('prefers explicit 8.7 over weekday wording', () => {
    const day = resolveShiftWriteDay(
      'שירי תגיע ביום רביעי 8.7 בערב',
      [],
      sundayMorning,
    );
    expect(day?.getDate()).toBe(8);
    expect(day?.getMonth()).toBe(6);
  });

  it('detects shift assignment phrasing', () => {
    expect(looksLikeShiftAssignment('שירי תגיע ביום רביעי 8.7 בערב')).toBe(
      true,
    );
    expect(looksLikeShiftAssignment('מתי התור הבא?')).toBe(false);
  });
});
