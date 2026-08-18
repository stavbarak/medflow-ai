import {
  extractTimeFromText,
  getJerusalemParts,
  jerusalemLocalToUtc,
  listDateMatchesInText,
  resolveYear,
  textHasExplicitTime,
} from './appointment-datetime';

export type ScheduleChange = {
  dateTime: string;
  hasTime: boolean;
};

/**
 * Parse a new date/time for rescheduling. With two dates (מ-20.8 ל-23.8), the
 * last date is the target day. Time is taken only from explicit clock tokens —
 * never from day numbers like the 23 in 23.8.
 */
export function parseScheduleChangeFromText(
  text: string,
  existingDateTime: Date,
  now = new Date(),
): ScheduleChange | null {
  const dates = listDateMatchesInText(text);
  const time = extractTimeFromText(text);
  const hasExplicitTime = textHasExplicitTime(text);

  if (dates.length === 0 && !hasExplicitTime) {
    return null;
  }

  const existing = getJerusalemParts(existingDateTime);

  if (dates.length >= 2) {
    const target = dates[dates.length - 1]!;
    const year = resolveYear(target.day, target.month, target.yearRaw, now);
    const hour = hasExplicitTime && time ? time.hour : existing.hour;
    const minute = hasExplicitTime && time ? time.minute : existing.minute;
    return {
      dateTime: jerusalemLocalToUtc(
        year,
        target.month,
        target.day,
        hour,
        minute,
      ).toISOString(),
      hasTime: hasExplicitTime || (existing.hour !== 12 || existing.minute !== 0),
    };
  }

  if (dates.length === 1) {
    const target = dates[0]!;
    const year = target.yearRaw
      ? resolveYear(target.day, target.month, target.yearRaw, now)
      : existing.year;
    const hour = hasExplicitTime && time ? time.hour : existing.hour;
    const minute = hasExplicitTime && time ? time.minute : existing.minute;
    const sameDay =
      target.day === existing.day &&
      target.month === existing.month &&
      year === existing.year;
    if (sameDay && !hasExplicitTime) {
      return null;
    }
    return {
      dateTime: jerusalemLocalToUtc(
        year,
        target.month,
        target.day,
        hour,
        minute,
      ).toISOString(),
      hasTime: hasExplicitTime || (!sameDay && existing.hour !== 12),
    };
  }

  if (hasExplicitTime && time) {
    return {
      dateTime: jerusalemLocalToUtc(
        existing.year,
        existing.month,
        existing.day,
        time.hour,
        time.minute,
      ).toISOString(),
      hasTime: true,
    };
  }

  return null;
}
