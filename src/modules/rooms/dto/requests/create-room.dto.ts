import { IsEnum, IsNumber, Min, Validate } from 'class-validator';
import { RoomsType } from '../../enum/room.enum.js';
import { RoomPriceValidation } from '../../validation/roomPrice.validation.js';

export class CreateRoomDto {
  @IsNumber()
  @Min(1)
  number: number;
  @IsNumber()
  @Min(1)
  numberOfRooms: number;
  @IsEnum(RoomsType)
  type: RoomsType;
  @IsNumber()
  @Validate(RoomPriceValidation, {
    message:
      'Room price should be equal or greater than 500 for Standard, equal or greater than 1000 for Premium insurance and equal or greater than 1500 for Lux',
  })
  pricePerNight: number;
}
