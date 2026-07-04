import { Module, forwardRef } from '@nestjs/common';
import { PhoneAllowlistModule } from '../phone-allowlist/phone-allowlist.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { ShiftsController } from './shifts.controller';
import { ShiftsScheduleService } from './shifts-schedule.service';
import { ShiftsService } from './shifts.service';

@Module({
  imports: [PhoneAllowlistModule, forwardRef(() => WhatsappModule)],
  controllers: [ShiftsController],
  providers: [ShiftsService, ShiftsScheduleService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
