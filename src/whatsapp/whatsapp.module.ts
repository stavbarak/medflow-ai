import { Module, forwardRef } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { WhatsappController } from './whatsapp.controller';
import { AiModule } from '../ai/ai.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { QueryModule } from '../query/query.module';
import { ConversationModule } from '../conversation/conversation.module';
import { ContactsModule } from '../contacts/contacts.module';
import { ShiftsModule } from '../shifts/shifts.module';

@Module({
  imports: [
    AiModule,
    AppointmentsModule,
    QueryModule,
    ConversationModule,
    ContactsModule,
    forwardRef(() => ShiftsModule),
  ],
  controllers: [WhatsappController],
  providers: [WhatsappService],
  exports: [WhatsappService],
})
export class WhatsappModule {}
