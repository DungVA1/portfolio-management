import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { EMAIL_PATTERN, TransformValue } from '../common/validation.js';

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

// Decorators run bottom-up and stop at the first failure (stopAtFirstError): keep the type check last.
export class CredentialsDto {
  @ApiProperty({ format: 'email', maxLength: 254, example: 'user@example.com' })
  @TransformValue((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v))
  @Matches(EMAIL_PATTERN, { message: 'must be a valid email' })
  @MaxLength(254, { message: 'must be at most 254 characters' })
  @IsString({ message: 'must be a string' })
  email: string;

  @ApiProperty({ format: 'password', minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @MaxLength(PASSWORD_MAX, { message: `must be at most ${PASSWORD_MAX} characters` })
  @MinLength(PASSWORD_MIN, { message: `must be at least ${PASSWORD_MIN} characters` })
  @IsString({ message: 'must be a string' })
  password: string;
}

export const NAME_MAX = 60;

export class UpdateProfileDto {
  @ApiProperty({ type: String, nullable: true, maxLength: NAME_MAX, description: 'Display name; null or "" removes it' })
  @TransformValue((v) => (typeof v === 'string' ? v.trim() || null : v))
  @ValidateIf((_, v) => v !== null) // null clears the name; a missing field is rejected by @IsString
  @MaxLength(NAME_MAX, { message: `must be at most ${NAME_MAX} characters` })
  @IsString({ message: 'must be a string' })
  name: string | null;
}

export class ChangePasswordDto {
  @ApiProperty({ format: 'password' })
  @MaxLength(PASSWORD_MAX, { message: `must be at most ${PASSWORD_MAX} characters` })
  @MinLength(1, { message: 'is required' })
  @IsString({ message: 'must be a string' })
  currentPassword: string;

  @ApiProperty({ format: 'password', minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @MaxLength(PASSWORD_MAX, { message: `must be at most ${PASSWORD_MAX} characters` })
  @MinLength(PASSWORD_MIN, { message: `must be at least ${PASSWORD_MIN} characters` })
  @IsString({ message: 'must be a string' })
  newPassword: string;
}
