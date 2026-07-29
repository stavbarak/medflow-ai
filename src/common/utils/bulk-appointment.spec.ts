import {
  inferImplicitAddTitle,
  looksLikeBulkAppointmentCreate,
  looksLikeImplicitNewAppointment,
  looksLikeUpdateMistakeComplaint,
  parseBulkAppointmentSlotsFromText,
} from './bulk-appointment';

const BULK_MESSAGE = `תוסיף את כל התורים האלה להקרנות:
חמישי 30.7 שעה 11
יום ראשון 2.8 שעה 1245
יום שני 3.8 שעה 13
יום שלישי 4.8 שעה 13`;

describe('bulk-appointment', () => {
  it('detects bulk create phrasing', () => {
    expect(looksLikeBulkAppointmentCreate(BULK_MESSAGE)).toBe(true);
  });

  it('detects implicit add with date', () => {
    const msg = 'תוסיף אקו לב ב-30.7 ב-9:30 באיכילוב';
    expect(looksLikeImplicitNewAppointment(msg)).toBe(true);
    expect(inferImplicitAddTitle(msg)).toBe('אקו לב');
  });

  it('detects mistaken-update complaint', () => {
    expect(
      looksLikeUpdateMistakeComplaint('לא ביקשתי לעדכן את הביקורת קרדיו'),
    ).toBe(true);
  });

  it('parses one slot per line with line-local time', () => {
    const slots = parseBulkAppointmentSlotsFromText(BULK_MESSAGE);
    expect(slots).toHaveLength(4);
    expect(slots[0]!.hasTime).toBe(true);
  });
});
