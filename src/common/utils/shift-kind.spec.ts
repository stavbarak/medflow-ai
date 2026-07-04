import {
  parseShiftKindFromLlmValue,
  parseShiftKindFromText,
  shiftKindHebrew,
} from './shift-kind';
import { ShiftKind } from '@prisma/client';

describe('shift-kind', () => {
  it('maps Hebrew block names', () => {
    expect(parseShiftKindFromText('בוקר')).toBe('morning');
    expect(parseShiftKindFromText('בבוקר')).toBe('morning');
    expect(parseShiftKindFromText('צהריים')).toBe('afternoon');
    expect(parseShiftKindFromText('ערב')).toBe('evening');
    expect(parseShiftKindFromText('עורב')).toBe('evening');
    expect(parseShiftKindFromText('לילה')).toBe('night');
  });

  it('maps LLM enum values', () => {
    expect(parseShiftKindFromLlmValue('evening')).toBe('evening');
    expect(parseShiftKindFromLlmValue('ערב')).toBe('evening');
  });

  it('labels in Hebrew', () => {
    const kinds: ShiftKind[] = ['morning', 'afternoon', 'evening', 'night'];
    expect(kinds.map(shiftKindHebrew)).toEqual([
      'בוקר',
      'צהריים',
      'ערב',
      'לילה',
    ]);
  });
});
