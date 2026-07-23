import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import {
  parseAllowedPhoneNumbersEnv,
  phoneNumbersFromRoster,
} from '../common/utils/family-roster-env';
import { normalizeIsraeliPhone, isDeliverableWhatsAppPhone } from '../common/utils/phone';
import { PHONE_NOT_ON_ALLOWLIST_HE } from './phone-allowlist.messages';

@Injectable()
export class FamilyMemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  normalize(input: string): string {
    return normalizeIsraeliPhone(input.trim());
  }

  /** Phones from ALLOWED_PHONE_NUMBERS env (comma-separated, optional :name:gender). */
  getEnvPhones(): string[] {
    const raw = this.config.get<string>('ALLOWED_PHONE_NUMBERS');
    if (!raw?.trim()) {
      return [];
    }
    return phoneNumbersFromRoster(parseAllowedPhoneNumbersEnv(raw));
  }

  async findByPhone(phoneInput: string) {
    const phoneNumber = this.normalize(phoneInput);
    return this.prisma.familyMember.findUnique({
      where: { phoneNumber },
      include: { user: { select: { id: true } } },
    });
  }

  /** DB row, or create from ALLOWED_PHONE_NUMBERS env entry when registering. */
  async findOrCreateFromEnv(phoneInput: string) {
    const existing = await this.findByPhone(phoneInput);
    if (existing) {
      return existing;
    }
    const phoneNumber = this.normalize(phoneInput);
    const raw = this.config.get<string>('ALLOWED_PHONE_NUMBERS');
    if (!raw?.trim()) {
      return null;
    }
    const entry = parseAllowedPhoneNumbersEnv(raw).find(
      (e) => e.phoneNumber === phoneNumber,
    );
    if (!entry) {
      return null;
    }
    return this.prisma.familyMember.upsert({
      where: { phoneNumber },
      create: {
        id: `fm-${phoneNumber}`,
        phoneNumber,
        displayName: entry.displayName ?? phoneNumber,
        gender: entry.gender ?? 'male',
      },
      update: {
        ...(entry.displayName ? { displayName: entry.displayName } : {}),
        ...(entry.gender ? { gender: entry.gender } : {}),
      },
      include: { user: { select: { id: true } } },
    });
  }

  async isAllowed(phoneInput: string): Promise<boolean> {
    const normalized = this.normalize(phoneInput);
    if (this.getEnvPhones().includes(normalized)) {
      return true;
    }
    const row = await this.prisma.familyMember.findUnique({
      where: { phoneNumber: normalized },
    });
    return row != null;
  }

  async assertAllowed(phoneInput: string): Promise<void> {
    if (!(await this.isAllowed(phoneInput))) {
      throw new ForbiddenException(PHONE_NOT_ON_ALLOWLIST_HE);
    }
  }

  /** All known family phones (DB + env roster) for broadcasts. */
  async listAllPhones(): Promise<string[]> {
    const rows = await this.prisma.familyMember.findMany({
      select: { phoneNumber: true },
    });
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of [...this.getEnvPhones(), ...rows.map((r) => r.phoneNumber)]) {
      if (!isDeliverableWhatsAppPhone(p) || seen.has(p)) {
        continue;
      }
      seen.add(p);
      out.push(p);
    }
    return out;
  }
}
