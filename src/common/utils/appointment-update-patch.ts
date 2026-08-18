import { parseScheduleChangeFromText } from './appointment-schedule';

export type AdditiveUpdatePatch = {
  title?: string;
  dateTime?: string;
  timeKnown?: boolean;
  location?: string;
  notes?: string;
  transport?: string;
  transportNotes?: string;
};

export type BuiltAdditiveUpdate = {
  patch: AdditiveUpdatePatch;
  timeMentionedInMessage: boolean;
};

type AppointmentRow = {
  dateTime: Date;
};

/** Apply explicit date/time changes from the user's message. */
export function buildSchedulePatch(
  payload: string,
  target: AppointmentRow,
): BuiltAdditiveUpdate {
  const patch: AdditiveUpdatePatch = {};
  const change = parseScheduleChangeFromText(payload, new Date(target.dateTime));
  if (!change) {
    return { patch, timeMentionedInMessage: false };
  }

  patch.dateTime = change.dateTime;
  patch.timeKnown = change.hasTime;
  return {
    patch,
    timeMentionedInMessage: change.hasTime,
  };
}
