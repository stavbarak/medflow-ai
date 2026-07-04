import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ShiftKind } from '@prisma/client';

export class UpsertShiftDto {
  @IsISO8601()
  date!: string;

  @IsEnum(ShiftKind)
  shift!: ShiftKind;

  @IsUUID()
  visitorFamilyMemberId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateShiftDto {
  @IsOptional()
  @IsUUID()
  visitorFamilyMemberId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
