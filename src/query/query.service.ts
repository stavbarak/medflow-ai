import { Injectable } from '@nestjs/common';
import { formatAppointmentWhenHebrew, jerusalemCalendarDayRange, jerusalemDateKey, parseRelativeCalendarDayFromText } from '../common/utils/appointment-datetime';
import { formatAppointmentTransportHebrew } from '../common/utils/appointment-transport';
import { shiftKindHebrew } from '../common/utils/shift-kind';
import { personaNameFromLabel } from '../common/utils/family-persona';
import { type PatientReplyOptions } from '../common/utils/patient-address';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { FamilyPersonaService } from '../phone-allowlist/family-persona.service';
import { ShiftsService } from '../shifts/shifts.service';
import { stripWakeWord } from '../common/utils/wake-word';
import {
  transportUserDisplay,
  transportUserSelect,
} from '../common/utils/user-profile';
import {
  extractTreatmentKeyword,
  keywordCountForQuestion,
} from '../common/utils/qna-facts-heuristic';
import {
  hasDisallowedLatin,
  stripDisallowedLatin,
} from '../common/utils/hebrew-only';
import type { ConversationTurnDto } from '../conversation/conversation.service';

@Injectable()
export class QueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly familyPersonas: FamilyPersonaService,
    private readonly shifts: ShiftsService,
  ) {}

  private static readonly factsInclude = {
    requirements: true,
    responsibleUser: { select: transportUserSelect },
    transportUser: { select: transportUserSelect },
  } as const;

  private async loadAppointmentsForFacts(opts: {
    from: Date;
    to?: Date;
    order: 'asc' | 'desc';
    take: number;
  }): Promise<any[]> {
    return this.prisma.appointment.findMany({
      where: {
        dateTime: {
          gte: opts.from,
          ...(opts.to ? { lt: opts.to } : {}),
        },
      },
      orderBy: { dateTime: opts.order },
      take: opts.take,
      include: QueryService.factsInclude,
    });
  }

  private toFactRow(
    a: any,
  ) {
    const timeKnown = a.timeKnown ?? true;
    return {
      id: a.id,
      title: a.title,
      dateTime: a.dateTime.toISOString(),
      timeKnown,
      whenHebrew: formatAppointmentWhenHebrew(a.dateTime, timeKnown),
      location: a.location,
      notes: a.notes,
      transportUser: transportUserDisplay(a.transportUser),
      transportNotes: a.transportNotes,
      transportDisplay: formatAppointmentTransportHebrew({
        transportUser: transportUserDisplay(a.transportUser),
        transportNotes: a.transportNotes,
      }),
      responsible: transportUserDisplay(a.responsibleUser),
      requirements: a.requirements.map((r: any) => ({
        description: r.description,
        isDone: r.isDone,
      })),
    };
  }

  /** Upcoming-only facts (used for wake-word list + lightweight Q&A). */
  async buildUpcomingFactsPayload() {
    const now = new Date();
    const upcoming = await this.loadAppointmentsForFacts({
      from: now,
      order: 'asc',
      take: 15,
    });
    return {
      generatedAt: now.toISOString(),
      scope: {
        kind: 'upcoming',
        limit: 15,
        count: upcoming.length,
      },
      upcomingAppointments: upcoming.map((a) => this.toFactRow(a)),
    };
  }

  private keywordFilter(
    keyword: string,
    dateTime?: { gte?: Date; lt?: Date },
  ) {
    return {
      AND: [
        {
          OR: [
            { title: { contains: keyword, mode: 'insensitive' as const } },
            { notes: { contains: keyword, mode: 'insensitive' as const } },
          ],
        },
        ...(dateTime ? [{ dateTime }] : []),
      ],
    };
  }

  /** Counts + rows for one treatment keyword (title/notes match). */
  private async loadKeywordStats(keyword: string, now: Date) {
    const pastFrom = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    const { end: endOfToday } = jerusalemCalendarDayRange(now);
    const rows = await this.prisma.appointment.findMany({
      where: this.keywordFilter(keyword, { gte: pastFrom }),
      orderBy: { dateTime: 'asc' },
      include: QueryService.factsInclude,
    });
    const beforeNow = rows.filter((r) => r.dateTime < now).length;
    const fromNowOn = rows.length - beforeNow;
    const throughEndOfToday = rows.filter((r) => r.dateTime < endOfToday).length;
    const totalMatching = rows.length;
    const buckets = { beforeNow, fromNowOn, throughEndOfToday, totalMatching };
    return {
      keyword,
      appointments: rows.map((a) => this.toFactRow(a)),
      ...buckets,
    };
  }

  /** Grounded Q&A facts: full calendar slice for the LLM; keyword stats when named in this turn. */
  async buildQnAFactsPayload(question: string) {
    const now = new Date();
    const pastFrom = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    const shiftFrom = this.shifts.calendarDayStart(now);
    const shiftTo = this.shifts.defaultRangeEnd(shiftFrom);
    const todayStart = shiftFrom;
    const tomorrowStart =
      parseRelativeCalendarDayFromText('מחר', now) ?? todayStart;

    const keyword = extractTreatmentKeyword(question);

    const upcomingPromise = this.loadAppointmentsForFacts({
      from: now,
      order: 'asc',
      take: 30,
    });
    const recentPastPromise = this.loadAppointmentsForFacts({
      from: pastFrom,
      to: now,
      order: 'desc',
      take: 200,
    });
    const keywordStatsPromise = keyword
      ? this.loadKeywordStats(keyword, now)
      : Promise.resolve(null);
    const shiftsPromise = this.prisma.shift.findMany({
      where: { date: { gte: shiftFrom, lt: shiftTo } },
      orderBy: [{ date: 'asc' }, { shift: 'asc' }],
      include: {
        visitor: { select: { displayName: true } },
      },
    });

    const [upcoming, recentPast, keywordStats, usefulContacts, shiftRows] =
      await Promise.all([
        upcomingPromise,
        recentPastPromise,
        keywordStatsPromise,
        this.loadUsefulContacts(),
        shiftsPromise,
      ]);

    const shifts = shiftRows.map((s) => {
      const dayKey = jerusalemDateKey(s.date);
      return {
        dateJerusalem: dayKey,
        dateHebrew: this.shifts.formatDayHeader(s.date),
        isToday: dayKey === jerusalemDateKey(todayStart),
        isTomorrow: dayKey === jerusalemDateKey(tomorrowStart),
        shift: s.shift,
        shiftHebrew: shiftKindHebrew(s.shift),
        visitor:
          personaNameFromLabel(s.visitor.displayName) ??
          s.visitor.displayName,
        notes: s.notes,
      };
    });

    const includeShifts =
      shifts.length > 0 ||
      /משמר|ביקור|אצל|ליד|מי\s+/.test(question);

    const stats = keywordStats
      ? {
          keyword: keywordStats.keyword,
          count: keywordCountForQuestion(question, keywordStats),
          appointments: keywordStats.appointments,
        }
      : undefined;

    return {
      generatedAt: now.toISOString(),
      scope: {
        kind: 'qna',
        upcomingLimit: 30,
        recentPastDays: 365,
        recentPastLimit: 200,
        upcomingCount: upcoming.length,
        recentPastCount: recentPast.length,
        shiftDays: 14,
        shiftCount: shifts.length,
      },
      stats,
      upcomingAppointments: upcoming.map((a) => this.toFactRow(a)),
      recentPastAppointments: recentPast.map((a) => this.toFactRow(a)),
      usefulContacts,
      ...(includeShifts
        ? {
            calendar: {
              todayJerusalem: jerusalemDateKey(todayStart),
              todayHebrew: this.shifts.formatDayHeader(todayStart),
              tomorrowJerusalem: jerusalemDateKey(tomorrowStart),
              tomorrowHebrew: this.shifts.formatDayHeader(tomorrowStart),
            },
            shifts,
          }
        : {}),
    };
  }

  /**
   * Grounded answer with a Hebrew-only guard: if the model leaks a non-Hebrew word,
   * retry once, then strip any stray Latin as a last resort.
   */
  private async answerGroundedWithGuard(
    question: string,
    factsJson: string,
    replyOptions?: PatientReplyOptions,
    history?: ConversationTurnDto[],
  ): Promise<string> {
    let answer = await this.ai.answerQuestionFromFacts(
      question,
      factsJson,
      replyOptions,
      history,
    );
    if (hasDisallowedLatin(answer)) {
      answer = await this.ai.answerQuestionFromFacts(
        question,
        factsJson,
        replyOptions,
        history,
      );
      if (hasDisallowedLatin(answer)) {
        answer = stripDisallowedLatin(answer);
      }
    }
    return answer.trim() || 'לא מצאתי תשובה במערכת. נסו לנסח שוב.';
  }

  private async loadUsefulContacts() {
    try {
      return await this.prisma.usefulContact.findMany({
        orderBy: { name: 'asc' },
        select: { name: true, value: true, notes: true },
      });
    } catch {
      return [];
    }
  }

  async answerQuestion(question: string) {
    const facts = await this.buildQnAFactsPayload(question);
    const factsJson = JSON.stringify(facts, null, 0);
    return this.answerGroundedWithGuard(question, factsJson);
  }

  /** Hebrew summary of upcoming appointments + requirements (no LLM). */
  async formatFactsDumpHebrew(
    facts: Awaited<ReturnType<QueryService['buildUpcomingFactsPayload']>>,
    replyOptions?: PatientReplyOptions,
  ): Promise<string> {
    const { upcomingAppointments } = facts;
    const second = replyOptions?.addressSecondPerson;
    const personas = await this.familyPersonas.getPersonas();
    if (upcomingAppointments.length === 0) {
      return second
        ? 'אין לך תורים קרובים במערכת כרגע.'
        : 'אין תורים קרובים במערכת כרגע.';
    }
    const lines = [
      second ? '📋 התורים שלך:' : '📋 תורים קרובים:',
      '',
    ];
    for (const a of upcomingAppointments) {
      const when = formatAppointmentWhenHebrew(a.dateTime, a.timeKnown);
      const timeSuffix = a.timeKnown ? '' : ' (השעה טרם נקבעה)';
      lines.push(`• ${a.title} — ${when}${timeSuffix}`);
      lines.push(`  📍 ${a.location}`);
      const transportLine = formatAppointmentTransportHebrew(
        {
          transportUser: a.transportUser,
          transportNotes: a.transportNotes,
        },
        { addressSecondPerson: second, personas },
      );
      if (transportLine) {
        lines.push(`  🚗 ${transportLine}`);
      }
      if (a.notes) {
        lines.push(`  📝 ${a.notes}`);
      }
      if (a.responsible?.name) {
        lines.push(`  👤 אחראי: ${a.responsible.name}`);
      }
      const openReqs = a.requirements.filter((r: { isDone: boolean }) => !r.isDone);
      if (openReqs.length) {
        lines.push('  משימות:');
        for (const r of openReqs) {
          lines.push(`    ○ ${r.description}`);
        }
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }

  async answerWakeWord(
    userText: string,
    replyOptions?: PatientReplyOptions,
    history?: ConversationTurnDto[],
  ): Promise<string> {
    const question = stripWakeWord(userText);
    if (!question) {
      const facts = await this.buildUpcomingFactsPayload();
      return this.formatFactsDumpHebrew(facts, replyOptions);
    }
    const facts = await this.buildQnAFactsPayload(question);
    const factsJson = JSON.stringify(facts, null, 0);
    return this.answerGroundedWithGuard(
      question,
      factsJson,
      replyOptions,
      history,
    );
  }
}
