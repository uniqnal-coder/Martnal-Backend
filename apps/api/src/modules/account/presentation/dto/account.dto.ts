import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Optional, Trim } from '../../../../core/presentation/validation';

export class UpdateMeDto {
  @ApiPropertyOptional({ maxLength: 120, example: 'Ahmad Ali' })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ maxLength: 32, nullable: true, example: '+964 750 123 4567' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;
}

class AddressFieldsDto {
  @ApiPropertyOptional({ maxLength: 120, nullable: true, example: 'Ankawa' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  area?: string | null;

  @ApiPropertyOptional({ maxLength: 200, nullable: true, example: '100m Street' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  street?: string | null;

  @ApiPropertyOptional({ maxLength: 300, nullable: true, example: 'Building 4, floor 2' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  details?: string | null;

  @ApiPropertyOptional({ maxLength: 16, nullable: true, example: '44001' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(16)
  postalCode?: string | null;

  @ApiPropertyOptional()
  @Optional()
  @IsBoolean()
  isDefault?: boolean;
}

export class CreateAddressDto extends AddressFieldsDto {
  @ApiProperty({ maxLength: 40, example: 'Home' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  label!: string;

  @ApiProperty({ maxLength: 120, example: 'Ahmad Ali' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  recipientName!: string;

  @ApiProperty({ maxLength: 32, example: '0750 123 4567' })
  @Trim()
  @IsString()
  @MaxLength(32)
  phone!: string;

  @ApiProperty({ maxLength: 80, example: 'Erbil' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  city!: string;
}

export class UpdateAddressDto extends AddressFieldsDto {
  @ApiPropertyOptional({ maxLength: 40 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  label?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  recipientName?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @Optional()
  @Trim()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  city?: string;
}
