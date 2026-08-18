import { buildSchedulePatch } from './appointment-update-patch';

describe('buildSchedulePatch', () => {
  const target = {
    dateTime: new Date('2026-07-30T06:30:00.000Z'), // 9:30 Jerusalem-ish
  };

  it('does not patch dateTime when only a date is mentioned', () => {
    const { patch, timeMentionedInMessage } = buildSchedulePatch(
      'תעדכן שהתור ב-30.7 הוא לביקורת קרדיו אונקולוגיה באיכילוב',
      target,
    );
    expect(patch.dateTime).toBeUndefined();
    expect(timeMentionedInMessage).toBe(false);
  });

  it('patches dateTime only when time is explicit', () => {
    const { patch, timeMentionedInMessage } = buildSchedulePatch(
      'תעדכן שהתור ב-30.7 הוא בשעה 9:30',
      target,
    );
    expect(patch.dateTime).toBeDefined();
    expect(timeMentionedInMessage).toBe(true);
  });

  it('reschedules to a new day when two dates are given', () => {
    const keytruda = {
      dateTime: new Date('2026-08-20T09:30:00.000Z'),
    };
    const { patch, timeMentionedInMessage } = buildSchedulePatch(
      'תשנה את התור של קיטרודה מ-20.8 ל-23.8 בשעה 12:30',
      keytruda,
    );
    expect(patch.dateTime).toBeDefined();
    expect(timeMentionedInMessage).toBe(true);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem',
      day: 'numeric',
      month: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    }).formatToParts(new Date(patch.dateTime!));
    const map = Object.fromEntries(
      parts.filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]),
    );
    expect(map.day).toBe('23');
    expect(parseInt(map.month!, 10)).toBe(8);
    expect(map.hour).toBe('12');
    expect(map.minute).toBe('30');
  });
});
