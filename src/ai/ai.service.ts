import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { parseAppointmentUpdateResponse } from './appointment-update';
import {
  parseShiftAssignmentResponse,
  type ShiftAssignmentFields,
} from './shift-assignment';
import { filterNotesToSourceText } from '../common/utils/notes-grounding';
import {
  mergeWakeAppointmentExtraction,
  type WakeAppointmentFields,
} from './wake-appointment';
import {
  type PatientReplyOptions,
  patientAnswerInstruction,
  patientLabelForPrompt,
  senderPersonaInstruction,
} from '../common/utils/patient-address';
import type { ConversationTurnDto } from '../conversation/conversation.service';
import { FamilyPersonaService } from '../phone-allowlist/family-persona.service';

@Injectable()
export class AiService {
  private readonly client: OpenAI | null;
  private readonly model: string;
  /** Single-patient context for prompts (Hebrew). */
  private readonly patientLabel: string;

  constructor(
    private readonly config: ConfigService,
    private readonly familyPersonas: FamilyPersonaService,
  ) {
    const key = this.config.get<string>('OPENAI_API_KEY');
    const baseURL = this.config.get<string>('OPENAI_BASE_URL');
    this.model = this.config.get<string>('OPENAI_MODEL') ?? 'gpt-4o-mini';
    this.patientLabel =
      this.config.get<string>('PATIENT_NAME')?.trim() || 'אבא (מטופל יחיד)';
    this.client = key
      ? new OpenAI({
          apiKey: key,
          baseURL: baseURL || undefined,
          timeout: 30_000,
          maxRetries: 2,
        })
      : null;
  }

  private ensureClient(): OpenAI {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'שירות בינה מלאכותית לא זמין (חסר מפתח API)',
      );
    }
    return this.client;
  }

  private async familyPersonaSuffix(): Promise<string> {
    const block = await this.familyPersonas.getPromptBlock();
    return block ? `\n\n${block}` : '';
  }

  async extractAppointmentFromText(
    text: string,
    replyOptions?: PatientReplyOptions,
  ): Promise<WakeAppointmentFields> {
    const openai = this.ensureClient();
    const label = patientLabelForPrompt(this.patientLabel, replyOptions);
    const personas = await this.familyPersonaSuffix();
    const completion = await openai.chat.completions.create({
      model: this.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You extract medical appointment information from Hebrew text for ONE patient (${label}). Return JSON with optional keys: title (specific visit type — never bare "תור" if details exist), location (when mentioned — use "טלפוני" for phone visits), transportDriver (first name only of who drives), transportNotes (ride details like מונית — NOT the driver's name), notes (prep, fasting, what to bring). Do NOT include dateTime.
Put the driver's NAME in transportDriver, NOT in notes. If the visit is telephonic or no ride is needed, leave transportDriver and transportNotes empty. Hebrew only.${personas}`,
        },
        { role: 'user', content: text },
      ],
    });
    const raw = completion.choices[0]?.message?.content;
    if (!raw) {
      throw new ServiceUnavailableException('לא התקבלה תשובה מהמודל');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new ServiceUnavailableException('פלט המודל אינו JSON תקין');
    }
    const merged = mergeWakeAppointmentExtraction(parsed, text);
    if (merged.notes?.trim()) {
      merged.notes = filterNotesToSourceText(merged.notes, text);
    }
    return merged;
  }

  /** One pass: read the message in context and return only fields to change. */
  async parseAppointmentUpdate(
    existing: {
      title: string;
      location: string;
      notes: string;
      dateTimeIso: string;
      transportDriver: string | null;
      transportNotes: string;
    },
    userMessage: string,
    replyOptions?: PatientReplyOptions,
  ) {
    const openai = this.ensureClient();
    const label = patientLabelForPrompt(this.patientLabel, replyOptions);
    const personas = await this.familyPersonaSuffix();
    const completion = await openai.chat.completions.create({
      model: this.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You interpret a Hebrew WhatsApp message about ONE existing medical appointment (${label}). Return JSON with ONLY fields the user wants to change:

{
  "title": optional string,
  "location": optional string — clinic/hospital, or "טלפוני" for phone visits,
  "notes": optional string — full updated prep/notes if the message adds or changes them,
  "transportDriver": optional string | null — driver first name; null to remove driver,
  "transportNotes": optional string | null — ride details; null to clear
}

Read natural Hebrew including negation and visit type:
- "טלפוני", "שיחה", "זום" → set location accordingly and clear transport unless a driver is explicitly named
- "אין צורך בהסעה", "בלי הסעה", "לא צריך נהג" → transportDriver: null, transportNotes: null
- Only include keys the message actually changes; omit unchanged fields
- Do NOT output dateTime (the server handles schedule separately)
- Hebrew only${personas}`,
        },
        {
          role: 'user',
          content: `EXISTING:\ntitle: ${existing.title}\nlocation: ${existing.location}\ndateTime: ${existing.dateTimeIso}\nnotes: ${existing.notes || '(ריק)'}\ntransportDriver: ${existing.transportDriver || '(אין)'}\ntransportNotes: ${existing.transportNotes || '(ריק)'}\n\nMESSAGE:\n${userMessage}`,
        },
      ],
    });
    const raw = completion.choices[0]?.message?.content;
    if (!raw) {
      return {};
    }
    try {
      return parseAppointmentUpdateResponse(JSON.parse(raw) as unknown);
    } catch {
      return {};
    }
  }

  async parseShiftAssignment(
    userMessage: string,
    replyOptions?: PatientReplyOptions,
  ): Promise<ShiftAssignmentFields> {
    const openai = this.ensureClient();
    const label = patientLabelForPrompt(this.patientLabel, replyOptions);
    const personas = await this.familyPersonaSuffix();
    const completion = await openai.chat.completions.create({
      model: this.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You extract a visit shift assignment from Hebrew WhatsApp text for ONE patient (${label}). Four blocks per day: morning (בוקר), afternoon (צהריים), evening (ערב), night (לילה). Return JSON:

{
  "visitorName": optional string — first name of family visitor,
  "date": optional ISO date YYYY-MM-DD or D.M / D.M.Y as written,
  "shift": optional "morning" | "afternoon" | "evening" | "night" or Hebrew block name,
  "clear": optional boolean — true when user cancels/clears a block (ביטול, תבטל),
  "notes": optional string — note for this block only
}

Examples: "שגיא בוקר ביום שני" → visitorName+shift+date; "תבטל ערב מחר" → clear+shift+date; "סתיו במקום שירי בערב מחר" → visitorName+shift+date. Omit fields not mentioned. Hebrew context only.${personas}`,
        },
        { role: 'user', content: userMessage },
      ],
    });
    const raw = completion.choices[0]?.message?.content;
    if (!raw) {
      return {};
    }
    try {
      return parseShiftAssignmentResponse(JSON.parse(raw) as unknown);
    } catch {
      return {};
    }
  }

  async answerQuestionFromFacts(
    question: string,
    factsJson: string,
    replyOptions?: PatientReplyOptions,
    history?: ConversationTurnDto[],
  ) {
    const openai = this.ensureClient();
    const addressHint = patientAnswerInstruction(replyOptions);
    const persona = senderPersonaInstruction(replyOptions);
    const personas = await this.familyPersonaSuffix();
    const completion = await openai.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'system',
          content: `Hebrew WhatsApp chat about one patient's appointments (${this.patientLabel}). Continue the conversation naturally and briefly.

Use FACTS for calendar data (times, places, transport, counts, shifts) — do not invent. Copy dates/times/places from FACTS. When FACTS.stats is present, stats.count is the number for this question and stats.appointments are the matching rows. When FACTS.shifts is present, use shift rows for visit blocks (בוקר/צהריים/ערב/לילה): match the day the user asked about via dateJerusalem, dateHebrew, isToday, isTomorrow, and FACTS.calendar (היום = calendar.todayJerusalem, מחר = calendar.tomorrowJerusalem). Do not use UTC ISO dates.

Reply in Hebrew only. Do not open every message with the user's name.${addressHint ? `\n${addressHint}` : ''}${persona}${personas}`,
        },
        ...this.historyMessages(history),
        {
          role: 'user',
          content: `FACTS:\n${factsJson}\n\nשאלה:\n${question}`,
        },
      ],
    });
    const text = completion.choices[0]?.message?.content?.trim();
    if (!text) {
      return 'לא הצלחתי להבין. נסו לנסח שוב.';
    }
    return text;
  }

  private historyMessages(
    history?: ConversationTurnDto[],
  ): { role: 'user' | 'assistant'; content: string }[] {
    if (!history?.length) {
      return [];
    }
    return history
      .filter((t) => t.text.trim())
      .map((t) => ({ role: t.role, content: t.text }));
  }
}
