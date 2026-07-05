import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ShiftKind } from '@prisma/client';

export class UpsertShiftDto {
  @IsISO8601()
  date!: string;

  @IsEnum(ShiftKind)
  shift!: ShiftKind;

  /** Roster member id (e.g. fm-9725…), or use visitorName for free text. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  visitorFamilyMemberId?: string;

  /** Free-text visitor; creates a guest roster row when not matched by name. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  visitorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateShiftDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  visitorFamilyMemberId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  visitorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
