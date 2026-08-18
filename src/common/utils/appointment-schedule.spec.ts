import { getJerusalemParts } from './appointment-datetime';
import { parseScheduleChangeFromText } from './appointment-schedule';

describe('parseScheduleChangeFromText', () => {
  const existing = new Date('2026-08-20T09:30:00.000Z'); // 20.8.2026 12:30 Jerusalem

  it('moves appointment from first date to second with explicit time', () => {
    const change = parseScheduleChangeFromText(
      'תשנה את התור של קיטרודה מ-20.8 ל-23.8 בשעה 12:30',
      existing,
      new Date('2026-08-18T07:00:00.000Z'),
    );
    expect(change).not.toBeNull();
    const parts = getJerusalemParts(new Date(change!.dateTime));
    expect(parts.day).toBe(23);
    expect(parts.month).toBe(8);
    expect(parts.hour).toBe(12);
    expect(parts.minute).toBe(30);
  });

  it('follow-up "תשנה את זה ל-23.8" keeps prior time, not 23:00', () => {
    const enriched =
      'תשנה את התור של קיטרודה מ-20.8 ל-23.8 בשעה 12:30\nתשנה את זה ל-23.8';
    const change = parseScheduleChangeFromText(
      enriched,
      existing,
      new Date('2026-08-18T07:00:00.000Z'),
    );
    expect(change).not.toBeNull();
    const parts = getJerusalemParts(new Date(change!.dateTime));
    expect(parts.day).toBe(23);
    expect(parts.hour).toBe(12);
    expect(parts.minute).toBe(30);
  });

  it('does not treat ל-23.8 as time 23:00', () => {
    const change = parseScheduleChangeFromText(
      'תשנה את זה ל-23.8',
      existing,
      new Date('2026-08-18T07:00:00.000Z'),
    );
    expect(change).not.toBeNull();
    const parts = getJerusalemParts(new Date(change!.dateTime));
    expect(parts.day).toBe(23);
    expect(parts.hour).toBe(12);
    expect(parts.minute).toBe(30);
  });
});
