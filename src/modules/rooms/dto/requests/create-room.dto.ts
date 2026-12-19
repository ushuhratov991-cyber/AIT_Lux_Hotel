import { RoomsType } from '../../enum/room.enum.js';

import { IsEnum, IsInt, IsNumber, IsPositive, Max } from 'class-validator';

export class CreateRoomDto {
  @IsInt()
  @IsPositive()
  number: number;

  @IsInt()
  @IsPositive()
  numberOfRooms: number;

  @IsEnum(RoomsType)
  type: RoomsType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999.99)
  pricePerNight: number;
}
