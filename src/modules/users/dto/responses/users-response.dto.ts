import { RoomResponseDto } from '../../../rooms/dto/responses/rooms-response.dto.js';

export class UserResponseDto {
  id: number;
  email: string;
  phone: string;
  room: RoomResponseDto;
}
