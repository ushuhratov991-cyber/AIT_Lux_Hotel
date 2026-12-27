import { IsString, IsNotEmpty } from 'class-validator';

export class AiChatRequestDto {
  @IsString()
  @IsNotEmpty()
  message: string;
}
