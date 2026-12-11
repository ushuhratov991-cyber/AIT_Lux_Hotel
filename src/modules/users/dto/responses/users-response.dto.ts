import { RoomResponseDto } from '../../../rooms/dto/index.js';

export class UserResponseDto {
  id: number;
  name: string;
  email: string;
  phone: string;
  room: RoomResponseDto | null;
  active: boolean;
}
