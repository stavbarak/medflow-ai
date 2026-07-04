import { ShiftKind } from '@prisma/client';

export type FamilyMemberOption = {
  id: string;
  name: string;
  gender: 'male' | 'female';
};

export type Shift = {
  id: string;
  date: string;
  shift: ShiftKind;
  shiftHebrew: string;
  visitorFamilyMemberId: string;
  visitorName: string;
  notes: string;
};

export const SHIFT_COLUMNS: { kind: ShiftKind; label: string }[] = [
  { kind: 'morning', label: 'בוקר' },
  { kind: 'afternoon', label: 'צהריים' },
  { kind: 'evening', label: 'ערב' },
  { kind: 'night', label: 'לילה' },
];
