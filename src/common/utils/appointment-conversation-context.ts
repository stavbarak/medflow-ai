import { listDateMatchesInText } from './appointment-datetime';

/** Merge follow-up text with recent user/assistant appointment context. */
export function enrichPayloadFromHistory(
  payload: string,
  history: { role: string; text: string }[],
): string {
  const t = payload.trim();
  if (!/(?:^|[,\s])(?:את\s+)?זה(?:\s|$)|(?:^|[,\s])אותו(?:\s|$)/iu.test(t)) {
    return payload;
  }
  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (!turn?.text?.trim()) {
      continue;
    }
    if (turn.role === 'user' && turn.text.length > t.length + 8) {
      return `${turn.text}\n${payload}`;
    }
  }
  return payload;
}

export function appointmentHintFromHistory(
  history: { role: string; text: string }[],
): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const text = history[i]?.text ?? '';
    const title =
      text.match(
        /(?:עדכנתי|הוספתי)(?:\s+(?:לך\s+)?תור)?:?\s+([^—\n,]+?)\s+—/iu,
      )?.[1]?.trim() ??
      text.match(/(?:תור|ביקור|עירוי|הקרנ)\S*\s+(?:של\s+)?([א-ת][א-ת\s'-]{2,})/iu)?.[1]?.trim();
    if (title && title.length >= 3 && title !== 'תור') {
      return title;
    }
    if (history[i]?.role === 'user') {
      const userTitle = text.match(
        /(?:קיטרודה|keytruda|אונקולוג|הקרנות|אקו|MRI|עירוי)/iu,
      )?.[0];
      if (userTitle) {
        return userTitle;
      }
    }
  }
  return '';
}

export function isAppointmentEditFollowUp(
  payload: string,
  history: { role: string; text: string }[],
): boolean {
  if (history.length === 0) {
    return false;
  }
  const recent = history.slice(-6);
  const inEditThread = recent.some(
    (t) =>
      t.role === 'assistant' &&
      /(?:עדכנתי|הוספתי)\s+(?:לך\s+)?תור/iu.test(t.text),
  );
  if (!inEditThread) {
    return false;
  }
  return (
    /(?:^|[,\s])(?:את\s+)?(?:זה|אותו)(?:\s|$)/iu.test(payload) ||
    (listDateMatchesInText(payload).length > 0 &&
      !/(?:תוסיף|הוסף|יש\s+.*תור)/iu.test(payload))
  );
}
