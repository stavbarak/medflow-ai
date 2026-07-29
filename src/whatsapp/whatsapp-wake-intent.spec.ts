import {
  classifyWakePayload,
  looksLikeAddingToExisting,
  looksLikeAppointmentUpdate,
  looksLikeNewAppointment,
  looksLikeNotesUpdate,
  looksLikeScheduleOnlyUpdate,
} from './whatsapp-wake-intent';

const BULK_RADIATION = `תוסיף את כל התורים האלה להקרנות:
חמישי 30.7 שעה 11
יום ראשון 2.8 שעה 1245`;

describe('classifyWakePayload', () => {
  it('detects update intent before create', () => {
    expect(
      classifyWakePayload('התבלבלת בתאריך, זה 25.5.2026 ותשנה את זה ל-11:00'),
    ).toBe('update');
  });

  it('detects create for new appointment text', () => {
    expect(
      classifyWakePayload(
        'לאבא יש תור במרפאה הפליאטיבית באיכילוב ביום שני ה-25.5',
      ),
    ).toBe('create');
  });

  it('detects bulk "תוסיף את כל התורים" as create not update', () => {
    expect(classifyWakePayload(BULK_RADIATION)).toBe('create');
    expect(looksLikeAppointmentUpdate(BULK_RADIATION)).toBe(false);
  });

  it('detects implicit add as create not update', () => {
    const msg = 'תוסיף אקו לב ב-30.7 ב-9:30 באיכילוב';
    expect(classifyWakePayload(msg)).toBe('create');
    expect(looksLikeAppointmentUpdate(msg)).toBe(false);
  });

  it('routes mistaken-update complaint to question', () => {
    expect(
      classifyWakePayload('לא ביקשתי לעדכן את הביקורת קרדיו'),
    ).toBe('question');
  });

  it('detects create for "תוסיף תור" (not update)', () => {
    const payload =
      'תוסיף תור לאבא פט סיטי ב-14.7 באיכילוב בשעה 11:00. שירי תיקח ותחזיר אותו';
    expect(looksLikeNewAppointment(payload)).toBe(true);
    expect(looksLikeAppointmentUpdate(payload)).toBe(false);
    expect(classifyWakePayload(payload)).toBe('create');
  });

  it('detects create for "יש לאבא תור ב-27.5"', () => {
    const payload =
      'יש לאבא תור ב-27.5 לעירוי קיטרודה באיכילוב בשעה 12:00. יגיע במונית וסתיו תהיה איתו שם';
    expect(looksLikeNewAppointment(payload)).toBe(true);
    expect(looksLikeAppointmentUpdate(payload)).toBe(false);
    expect(classifyWakePayload(payload)).toBe('create');
  });

  it('treats time-only follow-up as update (screenshot case)', () => {
    const payload = 'התור במרפאה הפליאטיבית הוא בשעה 11:00';
    expect(looksLikeAppointmentUpdate(payload)).toBe(true);
    expect(classifyWakePayload(payload)).toBe('update');
  });

  it('treats change-by-date as update', () => {
    const payload = 'תשנה את התור של ה-25.5 לשעה 11:00';
    expect(classifyWakePayload(payload)).toBe('update');
  });

  it('treats time change as schedule-only (not a notes edit)', () => {
    const payload = 'תשנה את התור של ה-25.5 לשעה 11:00';
    expect(looksLikeScheduleOnlyUpdate(payload)).toBe(true);
    expect(looksLikeNotesUpdate(payload)).toBe(false);
  });

  it('detects explicit notes updates', () => {
    expect(
      looksLikeNotesUpdate('תוסיף להערות שצריך להביא תוצאות דם'),
    ).toBe(true);
  });

  it('treats add-to-existing follow-ups as update intent', () => {
    expect(
      classifyWakePayload('תוסיף ששירי תיקח אותו'),
    ).toBe('update');
  });

  it('does not treat new booking notes as a notes-only update', () => {
    const payload = 'יש לאבא תור ב-27.5. יגיע במונית';
    expect(looksLikeNotesUpdate(payload)).toBe(false);
  });

  it('detects adding info to existing appointment', () => {
    expect(looksLikeAddingToExisting('תוסיף ששירי תיקח אותו')).toBe(true);
    expect(looksLikeAddingToExisting('תוסיף תור לאבא ב-14.7')).toBe(false);
  });

  it('detects transport update with hyphen date', () => {
    const payload =
      'תעדכן שבתור ב 14-7 בסוף שגיא יסיע ולא שירי';
    expect(classifyWakePayload(payload)).toBe('update');
  });

  it('defaults to question when the message is not an explicit calendar action', () => {
    expect(classifyWakePayload('כן')).toBe('question');
    expect(classifyWakePayload('לא')).toBe('question');
  });
});
