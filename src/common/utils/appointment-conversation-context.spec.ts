import {
  appointmentHintFromHistory,
  enrichPayloadFromHistory,
  isAppointmentEditFollowUp,
} from './appointment-conversation-context';

describe('appointment-conversation-context', () => {
  it('enriches "תשנה את זה" with prior user message', () => {
    const history = [
      {
        role: 'user',
        text: 'תשנה את התור של קיטרודה מ-20.8 ל-23.8 בשעה 12:30',
      },
      {
        role: 'assistant',
        text: 'עדכנתי תור: קיטרודה — 20.8.2026, 12:30, איכילוב.',
      },
    ];
    const enriched = enrichPayloadFromHistory('תשנה את זה ל-23.8', history);
    expect(enriched).toContain('קיטרודה');
    expect(enriched).toContain('תשנה את זה ל-23.8');
  });

  it('extracts appointment hint from assistant update reply', () => {
    const hint = appointmentHintFromHistory([
      {
        role: 'assistant',
        text: 'עדכנתי תור: קיטרודה — 20.8.2026, 12:30, איכילוב.',
      },
    ]);
    expect(hint.toLowerCase()).toContain('קיטרוד');
  });

  it('detects edit follow-up after assistant update', () => {
    const history = [
      {
        role: 'assistant',
        text: 'עדכנתי תור: קיטרודה — 20.8.2026, 12:30, איכילוב.',
      },
    ];
    expect(isAppointmentEditFollowUp('תשנה את זה ל-23.8', history)).toBe(true);
    expect(isAppointmentEditFollowUp('תוסיף תור חדש', history)).toBe(false);
  });
});
