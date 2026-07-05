import { Gender } from '@prisma/client';
import { normalizeIsraeliPhone } from './phone';

export type PatientReplyOptions = {
  /** When true, bot replies use אתה/לך/אותך (the sender is the patient). */
  addressSecondPerson: boolean;
  /** First name of the person we are replying to (for natural, personal replies). */
  senderName?: string | null;
  /** Gender of the person we are replying to (for correct gendered Hebrew). */
  senderGender?: Gender | null;
};

export function resolvePatientPhone(configValue?: string | null): string {
  const raw = configValue?.trim();
  return raw ? normalizeIsraeliPhone(raw) : '';
}

export function isPatientPhone(phoneInput: string, patientPhone: string): boolean {
  if (!patientPhone) {
    return false;
  }
  return normalizeIsraeliPhone(phoneInput.trim()) === patientPhone;
}

export function replyOptionsForSender(
  senderWaId: string,
  patientPhone: string,
  sender?: { name?: string | null; gender?: Gender | null },
): PatientReplyOptions {
  return {
    addressSecondPerson: isPatientPhone(senderWaId, patientPhone),
    senderName: sender?.name ?? null,
    senderGender: sender?.gender ?? null,
  };
}

/** Light post-processing for stored third-person phrases shown to the patient. */
export function adaptHebrewForPatientSecondPerson(text: string): string {
  return text
    .replace(/אותו/gu, 'אותך')
    .replace(/איתו/gu, 'איתך')
    .replace(/אליו/gu, 'אליך')
    .replace(/שלו/gu, 'שלך')
    .replace(/(?<![א-ת])לו(?![א-ת])/gu, 'לך')
    .replace(/אבא/gu, 'אתה')
    .replace(/\s+/g, ' ')
    .trim();
}

export function patientLabelForPrompt(
  defaultLabel: string,
  options?: PatientReplyOptions,
): string {
  if (options?.addressSecondPerson) {
    return 'the patient (the person messaging — use second person Hebrew: אתה/לך/אותך/יש לך when generating text for them)';
  }
  return defaultLabel;
}

export function patientAnswerInstruction(options?: PatientReplyOptions): string {
  if (!options?.addressSecondPerson) {
    return '';
  }
  return 'The reader is the patient — use second person (אתה/לך), not אבא.';
}

/**
 * Gender only — phrasing stays natural; no name/salutation rules.
 */
export function senderPersonaInstruction(options?: PatientReplyOptions): string {
  if (!options?.senderGender) {
    return '';
  }
  return options.senderGender === 'female'
    ? ' The reader is female — feminine Hebrew.'
    : ' The reader is male — masculine Hebrew.';
}
