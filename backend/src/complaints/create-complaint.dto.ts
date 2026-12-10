import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Убираем управляющие символы и пробелы по краям до проверки длины. */
const cleanText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim() : value;
const cleanLine = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001F]/g, ' ').trim() : value;

export class CreateComplaintDto {
  @Transform(cleanText)
  @IsString({ message: 'Опишите проблему текстом.' })
  @MinLength(8, { message: 'Опишите проблему подробнее: хотя бы несколько слов.' })
  @MaxLength(1500, { message: 'Текст слишком длинный: до 1500 символов.' })
  text!: string;

  @IsOptional()
  @Transform(cleanLine)
  @IsString({ message: 'Адрес должен быть строкой.' })
  @MaxLength(200, { message: 'Адрес слишком длинный: до 200 символов.' })
  address?: string;
}
