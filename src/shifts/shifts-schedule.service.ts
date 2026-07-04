import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { FamilyMemberService } from '../phone-allowlist/family-member.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { individualTarget } from '../whatsapp/whatsapp-send-target';
import { ShiftsService } from './shifts.service';

@Injectable()
export class ShiftsScheduleService {
  private readonly logger = new Logger(ShiftsScheduleService.name);

  constructor(
    private readonly shifts: ShiftsService,
    private readonly familyMembers: FamilyMemberService,
    private readonly whatsapp: WhatsappService,
    private readonly config: ConfigService,
  ) {}

  /** Saturday 22:00 Jerusalem — purge ended week + reminder to set next week. */
  @Cron('0 22 * * 6', { timeZone: 'Asia/Jerusalem' })
  async weeklyPurgeAndReminder(): Promise<void> {
    if (this.config.get<string>('SHIFT_WEEKLY_CRON') === 'disabled') {
      return;
    }

    const sundayStart = this.shifts.upcomingSundayStart(new Date());
    const removed = await this.shifts.purgeBefore(sundayStart);
    this.logger.log(
      `Shift weekly purge: removed ${removed} rows before ${sundayStart.toISOString()}`,
    );

    const token = this.config.get<string>('WHATSAPP_ACCESS_TOKEN');
    const phoneNumberId = this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID');
    if (!token || !phoneNumberId) {
      this.logger.warn('WhatsApp not configured — skipping shift weekly reminder');
      return;
    }

    const message =
      'סוף שבוע — אפשר לעדכן משמרות לשבוע הבא. שלחו משמרות לראות את הלוח.';
    const phones = await this.familyMembers.listAllPhones();
    for (const phone of phones) {
      try {
        await this.whatsapp.sendWhatsappMessage(
          individualTarget(phone),
          message,
        );
      } catch (err) {
        this.logger.warn(
          `Shift reminder failed for ${phone}: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
  }
}
