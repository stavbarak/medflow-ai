import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShiftKind } from '@prisma/client';
import {
  getJerusalemParts,
  jerusalemCalendarDayRange,
  jerusalemLocalToUtc,
  JERUSALEM_TZ,
} from '../common/utils/appointment-datetime';
import {
  SHIFT_KIND_ORDER,
  shiftKindHebrew,
} from '../common/utils/shift-kind';
import { personaNameFromLabel } from '../common/utils/family-persona';
import { PrismaService } from '../prisma/prisma.service';
import { FamilyPersonaService } from '../phone-allowlist/family-persona.service';
import {
  formatShiftQuestionAnswer,
  resolveShiftQuestionBlock,
  resolveShiftQuestionDay,
} from '../common/utils/shift-question';
import { UpsertShiftDto, UpdateShiftDto } from './dto/upsert-shift.dto';

const shiftInclude = {
  visitor: {
    select: { id: true, displayName: true, gender: true },
  },
} as const;

export type ShiftDto = {
  id: string;
  date: string;
  shift: ShiftKind;
  shiftHebrew: string;
  visitorFamilyMemberId: string;
  visitorName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly familyPersonas: FamilyPersonaService,
  ) {}

  private async resolveVisitorId(
    dto: Pick<UpsertShiftDto, 'visitorFamilyMemberId' | 'visitorName'>,
  ): Promise<string> {
    if (dto.visitorFamilyMemberId?.trim()) {
      const n = await this.prisma.familyMember.count({
        where: { id: dto.visitorFamilyMemberId.trim() },
      });
      if (!n) {
        throw new BadRequestException('מבקר לא נמצא ברשימה');
      }
      return dto.visitorFamilyMemberId.trim();
    }
    if (dto.visitorName?.trim()) {
      const member = await this.familyPersonas.findOrCreateMemberByName(
        dto.visitorName,
      );
      return member.id;
    }
    throw new BadRequestException('יש לציין מבקר');
  }

  private mapRow(row: {
    id: string;
    date: Date;
    shift: ShiftKind;
    visitorFamilyMemberId: string;
    notes: string;
    createdAt: Date;
    updatedAt: Date;
    visitor: { displayName: string };
  }): ShiftDto {
    return {
      id: row.id,
      date: row.date.toISOString(),
      shift: row.shift,
      shiftHebrew: shiftKindHebrew(row.shift),
      visitorFamilyMemberId: row.visitorFamilyMemberId,
      visitorName:
        personaNameFromLabel(row.visitor.displayName) ??
        row.visitor.displayName,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Midnight Jerusalem for a calendar day (UTC instant). */
  calendarDayStart(day: Date): Date {
    const { year, month, day: d } = getJerusalemParts(day);
    return jerusalemLocalToUtc(year, month, d, 0, 0);
  }

  /** Rolling N-day window from today (Jerusalem), inclusive. */
  rollingDayStarts(fromDay: Date, count: number): Date[] {
    const days: Date[] = [];
    let cursor = this.calendarDayStart(fromDay);
    for (let i = 0; i < count; i++) {
      days.push(new Date(cursor));
      const parts = getJerusalemParts(cursor);
      let y = parts.year;
      let m = parts.month;
      let d = parts.day + 1;
      const dim = new Date(y, m, 0).getDate();
      if (d > dim) {
        d = 1;
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
      cursor = jerusalemLocalToUtc(y, m, d, 0, 0);
    }
    return days;
  }

  defaultRangeEnd(from: Date): Date {
    const starts = this.rollingDayStarts(from, 14);
    const last = starts[starts.length - 1];
    const { end } = jerusalemCalendarDayRange(last);
    return end;
  }

  async findInRange(fromIso?: string, toIso?: string): Promise<ShiftDto[]> {
    const now = new Date();
    const from = fromIso ? new Date(fromIso) : this.calendarDayStart(now);
    const to = toIso ? new Date(toIso) : this.defaultRangeEnd(from);
    const rows = await this.prisma.shift.findMany({
      where: { date: { gte: from, lt: to } },
      orderBy: [{ date: 'asc' }, { shift: 'asc' }],
      include: shiftInclude,
    });
    return rows.map((r) => this.mapRow(r));
  }

  async findByDay(isoDate: string): Promise<ShiftDto[]> {
    const day = new Date(isoDate);
    if (Number.isNaN(day.getTime())) {
      throw new BadRequestException('תאריך לא תקין');
    }
    const { start, end } = jerusalemCalendarDayRange(day);
    const rows = await this.prisma.shift.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: { shift: 'asc' },
      include: shiftInclude,
    });
    return rows.map((r) => this.mapRow(r));
  }

  async upsert(dto: UpsertShiftDto): Promise<ShiftDto> {
    const date = this.calendarDayStart(new Date(dto.date));
    const visitorFamilyMemberId = await this.resolveVisitorId(dto);
    const row = await this.prisma.shift.upsert({
      where: {
        date_shift: { date, shift: dto.shift },
      },
      create: {
        date,
        shift: dto.shift,
        visitorFamilyMemberId,
        notes: dto.notes ?? '',
      },
      update: {
        visitorFamilyMemberId,
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
      include: shiftInclude,
    });
    return this.mapRow(row);
  }

  async update(id: string, dto: UpdateShiftDto): Promise<ShiftDto> {
    await this.ensureExists(id);
    const data: {
      visitorFamilyMemberId?: string;
      notes?: string;
    } = {};
    if (dto.visitorFamilyMemberId || dto.visitorName) {
      data.visitorFamilyMemberId = await this.resolveVisitorId(dto);
    }
    if (dto.notes !== undefined) {
      data.notes = dto.notes;
    }
    const row = await this.prisma.shift.update({
      where: { id },
      data,
      include: shiftInclude,
    });
    return this.mapRow(row);
  }

  async remove(id: string): Promise<ShiftDto> {
    await this.ensureExists(id);
    const row = await this.prisma.shift.delete({
      where: { id },
      include: shiftInclude,
    });
    return this.mapRow(row);
  }

  async clearByDateAndShift(date: Date, shift: ShiftKind): Promise<boolean> {
    const dayStart = this.calendarDayStart(date);
    const deleted = await this.prisma.shift.deleteMany({
      where: { date: dayStart, shift },
    });
    return deleted.count > 0;
  }

  async findOneByDateAndShift(
    date: Date,
    shift: ShiftKind,
  ): Promise<ShiftDto | null> {
    const dayStart = this.calendarDayStart(date);
    const row = await this.prisma.shift.findUnique({
      where: { date_shift: { date: dayStart, shift } },
      include: shiftInclude,
    });
    return row ? this.mapRow(row) : null;
  }

  async patchNotes(
    date: Date,
    shift: ShiftKind,
    notes: string,
  ): Promise<ShiftDto | null> {
    const dayStart = this.calendarDayStart(date);
    const existing = await this.prisma.shift.findUnique({
      where: { date_shift: { date: dayStart, shift } },
    });
    if (!existing) {
      return null;
    }
    const row = await this.prisma.shift.update({
      where: { id: existing.id },
      data: { notes },
      include: shiftInclude,
    });
    return this.mapRow(row);
  }

  /** Delete all shifts strictly before the given instant. */
  async purgeBefore(before: Date): Promise<number> {
    const result = await this.prisma.shift.deleteMany({
      where: { date: { lt: before } },
    });
    return result.count;
  }

  /** Start of upcoming Sunday in Jerusalem (Saturday purge boundary). */
  upcomingSundayStart(from = new Date()): Date {
    const start = this.calendarDayStart(from);
    const weekday = start.toLocaleDateString('en-US', {
      timeZone: JERUSALEM_TZ,
      weekday: 'short',
    });
    const dowMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dow = dowMap[weekday] ?? 0;
    const daysUntil = dow === 0 ? 7 : 7 - dow;
    const starts = this.rollingDayStarts(start, daysUntil + 1);
    return starts[daysUntil] ?? start;
  }

  formatDayHeader(day: Date): string {
    return day.toLocaleDateString('he-IL', {
      timeZone: JERUSALEM_TZ,
      weekday: 'long',
      day: 'numeric',
      month: 'numeric',
    });
  }

  /** Deterministic 7×4 grid for WhatsApp list. */
  async formatShiftGridHebrew(dayCount = 7): Promise<string> {
    const now = new Date();
    const dayStarts = this.rollingDayStarts(now, dayCount);
    const { end } = jerusalemCalendarDayRange(
      dayStarts[dayStarts.length - 1] ?? now,
    );
    const rows = await this.prisma.shift.findMany({
      where: {
        date: { gte: dayStarts[0], lt: end },
      },
      include: shiftInclude,
    });
    const byKey = new Map<string, (typeof rows)[0]>();
    for (const r of rows) {
      byKey.set(`${r.date.toISOString()}:${r.shift}`, r);
    }

    const lines = [`📋 משמרות (${dayCount} ימים):`, ''];
    for (const dayStart of dayStarts) {
      lines.push(this.formatDayHeader(dayStart));
      for (const kind of SHIFT_KIND_ORDER) {
        const row = byKey.get(`${dayStart.toISOString()}:${kind}`);
        const label = shiftKindHebrew(kind);
        if (row) {
          const name =
            personaNameFromLabel(row.visitor.displayName) ??
            row.visitor.displayName;
          const note = row.notes?.trim();
          lines.push(`  ${label}: ${name}${note ? ` (${note})` : ''}`);
        } else {
          lines.push(`  ${label}: —`);
        }
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }

  /** Deterministic shift Q&A — reads DB directly; no LLM. */
  async answerShiftQuestionHebrew(
    question: string,
    history: { role: string; text: string }[] = [],
    now = new Date(),
  ): Promise<string> {
    const day = resolveShiftQuestionDay(question, history, now);
    const block = resolveShiftQuestionBlock(question, history);
    const { start, end } = jerusalemCalendarDayRange(day);
    const rows = await this.prisma.shift.findMany({
      where: { date: { gte: start, lt: end } },
      include: shiftInclude,
    });
    const visitors: Partial<Record<ShiftKind, string | null>> = {};
    for (const kind of SHIFT_KIND_ORDER) {
      const row = rows.find((r) => r.shift === kind);
      visitors[kind] = row
        ? personaNameFromLabel(row.visitor.displayName) ??
          row.visitor.displayName
        : null;
    }
    return formatShiftQuestionAnswer({ day, now, block, visitors });
  }

  async listFamilyMembers() {
    const rows = await this.prisma.familyMember.findMany({
      select: { id: true, displayName: true, gender: true },
      orderBy: { displayName: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      name: personaNameFromLabel(r.displayName) ?? r.displayName,
      gender: r.gender,
    }));
  }

  private async ensureExists(id: string) {
    const n = await this.prisma.shift.count({ where: { id } });
    if (!n) {
      throw new NotFoundException('משמרת לא נמצאה');
    }
  }
}
