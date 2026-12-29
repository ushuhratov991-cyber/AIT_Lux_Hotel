import { RoomResponseDto } from '../../../rooms/dto/index.js';

import {UserRole} from '../../enum/user-role.enum.js'; 

export class UserResponseDto {
  id: number;
  name: string;
  email: string;
  phone: string;
  room: RoomResponseDto | null;
  userType: UserRole;
  active: boolean;
}
