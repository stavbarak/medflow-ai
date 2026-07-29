import {
  listDateMatchesInText,
  parseAppointmentWhenFromMatch,
  textHasExplicitTime,
  type ParsedAppointmentWhen,
} from './appointment-datetime';
import { inferTitleFromText } from './wake-appointment-fields';

const DATE_HINT_RE = /\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?/u;

const ADD_VERB_RE =
  /(?:^|[,\s])(?:תוסיף|תוסיפי|הוסף|הוסיפי|נוסף)/iu;

const EXISTING_APPOINTMENT_RE =
  /(?:^|[,\s])התור\s+(?:ב|במ|ב-|ל|של|הוא|היא|בשעה)|תור\s+של(?:\s+ה)?-?|(?:^|[,\s])התור\s+הוא|שהתור\s+ל/iu;

const NEW_APPOINTMENT_INLINE_RE =
  /(?:יש\s+(?:ל(?:אבא|אמא|מטופל)\s+)?תור|(?:תוסיף|תוסיפי|הוסף|הוסיפי|נוסף)\s+(?:את\s+)?(?:כל\s+)?(?:ה)?(?:תור|תורים)|תור\s+חדש|לקבוע|לתאם|נקבע(?:\s+תור)?)/iu;

/** User is booking several appointments in one message. */
export function looksLikeBulkAppointmentCreate(payload: string): boolean {
  if (
    /(?:תוסיף|תוסיפי|הוסף|הוסיפי)\s+את\s+כל\s+התורים/iu.test(payload)
  ) {
    return true;
  }
  const dates = listDateMatchesInText(payload);
  return (
    dates.length >= 2 &&
    /(?:תוסיף|תוסיפי|הוסף|הוסיפי)\s+(?:את\s+)?(?:כל\s+)?(?:ה)?(?:תור|תורים)/iu.test(
      payload,
    )
  );
}

/**
 * "תוסיף אקו לב ב-30.7" — add verb + date, not editing named existing row.
 * Distinct from "תוסיף ששירי תיקח" (transport note on existing).
 */
export function looksLikeImplicitNewAppointment(payload: string): boolean {
  if (looksLikeBulkAppointmentCreate(payload)) {
    return true;
  }
  if (NEW_APPOINTMENT_INLINE_RE.test(payload)) {
    return true;
  }
  if (!ADD_VERB_RE.test(payload)) {
    return false;
  }
  if (EXISTING_APPOINTMENT_RE.test(payload)) {
    return false;
  }
  if (/(?:^|[,\s])ה?(?:ביקורת|תור)\s+/iu.test(payload) && !DATE_HINT_RE.test(payload)) {
    return false;
  }
  if (
    /(?:תוסיף|תוסיפי|הוסף|הוסיפי)\s+(?:ש|א(?:ת|תה)\s+)/iu.test(payload) &&
    !DATE_HINT_RE.test(payload)
  ) {
    return false;
  }
  return DATE_HINT_RE.test(payload);
}

/** Pure complaint about a mistaken update — not a new edit command. */
export function looksLikeUpdateMistakeComplaint(payload: string): boolean {
  if (
    !/(?:לא\s+ביקשתי|לא\s+רציתי|למה\s+עדכנת|למה\s+שינית)/iu.test(payload)
  ) {
    return false;
  }
  return !(
    DATE_HINT_RE.test(payload) ||
    textHasExplicitTime(payload) ||
    /(?:זה|הוא|היא)\s+(?:ב(?:שעה)?|ב[-–])/iu.test(payload) ||
    /(?:תחזיר|תחזירי|החזר)\s+(?:א(?:ת|תה)\s+)?/iu.test(payload)
  );
}

/** Title from "…כל התורים האלה להקרנות:" header lines. */
export function inferBulkAppointmentTitle(text: string): string | undefined {
  const header = text.split('\n')[0] ?? text;
  const afterThese = header.match(/אלה\s+(ל[א-ת'-]+)/u);
  if (afterThese?.[1]) {
    const t = afterThese[1].replace(/^ל/u, '').trim();
    if (t.length >= 2) {
      return t;
    }
  }
  return inferTitleFromText(text);
}

/** "תוסיף אקו לב ב-30.7" → אקו לב */
export function inferImplicitAddTitle(text: string): string | undefined {
  const m = text.match(
    /(?:תוסיף|תוסיפי|הוסף|הוסיפי)\s+(?!את\s+כל\s+התורים)([א-ת][א-ת\s'-]{2,}?)(?:\s+ב[-\d]|\s+ב(?:שעה|איכילוב|בית)|\s*$)/iu,
  );
  if (m?.[1]?.trim()) {
    const t = m[1].trim();
    if (t.length >= 2 && t !== 'את') {
      return t;
    }
  }
  return undefined;
}

/** One slot per line that contains a D.M date; time parsed from that line only. */
export function parseBulkAppointmentSlotsFromText(
  text: string,
  now = new Date(),
): ParsedAppointmentWhen[] {
  const slots: ParsedAppointmentWhen[] = [];
  for (const line of text.split(/\n+/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    const dates = listDateMatchesInText(trimmed);
    if (dates.length === 0) {
      continue;
    }
    const ref = dates[dates.length - 1]!;
    slots.push(
      parseAppointmentWhenFromMatch(
        ref.day,
        ref.month,
        ref.yearRaw,
        trimmed,
        now,
      ),
    );
  }
  return slots;
}

export function looksLikeAnyNewAppointment(payload: string): boolean {
  return (
    looksLikeBulkAppointmentCreate(payload) ||
    looksLikeImplicitNewAppointment(payload) ||
    NEW_APPOINTMENT_INLINE_RE.test(payload)
  );
}
