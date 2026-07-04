import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ShiftsService } from './shifts.service';
import { UpsertShiftDto, UpdateShiftDto } from './dto/upsert-shift.dto';

@Controller('shifts')
@UseGuards(AuthGuard('jwt'))
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get('family-members')
  listFamilyMembers() {
    return this.shifts.listFamilyMembers();
  }

  @Get()
  findInRange(@Query('from') from?: string, @Query('to') to?: string) {
    return this.shifts.findInRange(from, to);
  }

  @Get('day/:isoDate')
  findByDay(@Param('isoDate') isoDate: string) {
    return this.shifts.findByDay(isoDate);
  }

  @Put()
  upsert(@Body() dto: UpsertShiftDto) {
    return this.shifts.upsert(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateShiftDto) {
    return this.shifts.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.shifts.remove(id);
  }
}
