import { RoomsType } from '../../enum/room.enum.js';

export class RoomResponseDto {
  id: number;
  number: number;
  numberOfRooms: number;
  type: RoomsType;
  pricePerNight: number;
  isBooked: boolean;
}
