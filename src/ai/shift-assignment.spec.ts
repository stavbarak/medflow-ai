import { parseShiftAssignmentResponse } from './shift-assignment';

describe('shift-assignment', () => {
  it('parses clear and visitor fields', () => {
    expect(
      parseShiftAssignmentResponse({
        visitorName: 'סתיו',
        shift: 'morning',
        date: '2026-07-07',
        clear: false,
        notes: 'מביא אוכל',
      }),
    ).toEqual({
      visitorName: 'סתיו',
      shift: 'morning',
      date: '2026-07-07',
      clear: false,
      notes: 'מביא אוכל',
    });
  });

  it('parses clear flag', () => {
    expect(
      parseShiftAssignmentResponse({ clear: true, shift: 'evening' }),
    ).toEqual({
      visitorName: null,
      date: null,
      shift: 'evening',
      clear: true,
      notes: null,
    });
  });
});
