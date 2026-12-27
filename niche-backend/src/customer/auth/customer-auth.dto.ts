import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsMongoId, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';

export class RequestOtpDto {
  @ApiProperty({ example: '0791234567', description: 'Local or international format; normalized to E.164.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone!: string;
}

export class VerifyOtpDto extends RequestOtpDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

export class AddressInputDto {
  @ApiPropertyOptional({ example: 'Home' })
  @IsOptional() @IsString() @MaxLength(50)
  label?: string;

  @ApiPropertyOptional({ description: 'Defaults to the customer name.' })
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100)
  recipientName?: string;

  @ApiPropertyOptional({ description: 'Defaults to the customer phone.' })
  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @ApiProperty() @IsMongoId() cityId!: string;
  @ApiProperty() @IsMongoId() areaId!: string;
  @ApiProperty({ example: 'Wasfi Al-Tal St.' }) @IsString() @IsNotEmpty() @MaxLength(200) street!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) building?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) apartment?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) deliveryNotes?: string;
}

export class CompleteRegistrationDto {
  @ApiProperty({ description: 'Returned by /otp/verify when isNewUser is true.' })
  @IsString() @IsNotEmpty()
  registrationToken!: string;

  @ApiProperty({ example: 'Omar' }) @IsString() @IsNotEmpty() @MaxLength(50) firstName!: string;
  @ApiProperty({ example: 'Haddad' }) @IsString() @IsNotEmpty() @MaxLength(50) lastName!: string;

  @ApiProperty({ type: AddressInputDto })
  @ValidateNested()
  @Type(() => AddressInputDto)
  address!: AddressInputDto;
}

export class SaveAddressDto extends AddressInputDto {
  @ApiPropertyOptional({ description: 'Make this the default address.' })
  @IsOptional() @IsBoolean()
  isDefault?: boolean;
}
