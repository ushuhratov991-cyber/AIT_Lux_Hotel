import { RoomsType } from '../../enum/room.enum.js';

import {IsEnum, IsIn, IsInt, IsNumber, IsPositive} from "class-validator"; 

export class CreateRoomDto {
  @IsInt()
  @IsPositive()
  number: number;

  @IsInt()
  @IsPositive()
  numberOfRooms: number;

  @IsEnum(RoomsType)
  type: RoomsType;

  @IsNumber({maxDecimalPlaces: 3})
  pricePerNight: number;
}
