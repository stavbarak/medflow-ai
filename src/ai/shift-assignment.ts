import { ShiftKind } from '@prisma/client';
import { parseShiftKindFromLlmValue } from '../common/utils/shift-kind';

export type ShiftAssignmentFields = {
  visitorName?: string | null;
  date?: string | null;
  shift?: ShiftKind | null;
  clear?: boolean;
  notes?: string | null;
};

export function parseShiftAssignmentResponse(
  raw: unknown,
): ShiftAssignmentFields {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const o = raw as Record<string, unknown>;
  const shift = parseShiftKindFromLlmValue(o.shift);
  return {
    visitorName:
      typeof o.visitorName === 'string' ? o.visitorName.trim() || null : null,
    date: typeof o.date === 'string' ? o.date.trim() || null : null,
    shift,
    clear: o.clear === true,
    notes: typeof o.notes === 'string' ? o.notes : null,
  };
}
