import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class RegisterDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsEmail({}, { message: "Введите корректный email." })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8, { message: "Пароль должен содержать минимум 8 символов." })
  @MaxLength(72, { message: "Пароль слишком длинный." })
  password!: string;
}
