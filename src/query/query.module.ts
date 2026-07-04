import { Module } from '@nestjs/common';
import { QueryService } from './query.service';
import { QueryController } from './query.controller';
import { AiModule } from '../ai/ai.module';
import { ShiftsModule } from '../shifts/shifts.module';

@Module({
  imports: [AiModule, ShiftsModule],
  controllers: [QueryController],
  providers: [QueryService],
  exports: [QueryService],
})
export class QueryModule {}
