import { ShiftKind } from '@prisma/client';

export const SHIFT_KIND_ORDER: ShiftKind[] = [
  'morning',
  'afternoon',
  'evening',
  'night',
];

const HEBREW_BY_KIND: Record<ShiftKind, string> = {
  morning: 'בוקר',
  afternoon: 'צהריים',
  evening: 'ערב',
  night: 'לילה',
};

export function shiftKindHebrew(kind: ShiftKind): string {
  return HEBREW_BY_KIND[kind];
}

/** Map Hebrew block names (and common typos) to ShiftKind. */
export function parseShiftKindFromText(text: string): ShiftKind | null {
  const t = text.trim();
  if (!t) {
    return null;
  }
  if (/(?:^|[\s,])בוקר(?:[\s,]|$)/u.test(t)) {
    return 'morning';
  }
  if (/\bבבוקר\b/u.test(t) || /בבוקר/u.test(t)) {
    return 'morning';
  }
  if (/(?:^|[\s,])צהריים(?:[\s,]|$)/u.test(t) || /\bבצהריים\b/u.test(t)) {
    return 'afternoon';
  }
  if (
    /(?:^|[\s,])ערב(?:[\s,]|$)/u.test(t) ||
    /\bבערב\b/u.test(t) ||
    /(?:^|[\s,])עורב(?:[\s,]|$)/u.test(t)
  ) {
    return 'evening';
  }
  if (/(?:^|[\s,])לילה(?:[\s,]|$)/u.test(t) || /\bבלילה\b/u.test(t)) {
    return 'night';
  }
  return null;
}

export function parseShiftKindFromLlmValue(value: unknown): ShiftKind | null {
  if (typeof value !== 'string') {
    return null;
  }
  const v = value.trim().toLowerCase();
  if (
    v === 'morning' ||
    v === 'בוקר' ||
    v === 'boker'
  ) {
    return 'morning';
  }
  if (
    v === 'afternoon' ||
    v === 'צהריים' ||
    v === 'tzaharayim'
  ) {
    return 'afternoon';
  }
  if (
    v === 'evening' ||
    v === 'ערב' ||
    v === 'erev'
  ) {
    return 'evening';
  }
  if (
    v === 'night' ||
    v === 'לילה' ||
    v === 'layla'
  ) {
    return 'night';
  }
  return parseShiftKindFromText(value);
}
