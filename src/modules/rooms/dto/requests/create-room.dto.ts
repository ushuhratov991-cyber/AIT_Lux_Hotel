import { RoomsType } from '../../enum/room.enum.js';
import { RoomPriceValidation } from '../../validation/roomPrice.validation.js';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsPositive,
  Max,
  Min,
  Validate,
} from 'class-validator';

export class CreateRoomDto {
  @IsInt()
  @IsPositive()
  @Min(1)
  number: number;

  @IsInt()
  @IsPositive()
  @Min(1)
  numberOfRooms: number;

  @IsEnum(RoomsType)
  type: RoomsType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999.99)
  @Validate(RoomPriceValidation, {
    message:
      'Room price should be equal or greater than 500 for Standard, equal or greater than 1000 for Premium insurance and equal or greater than 1500 for Lux',
  })
  pricePerNight: number;
}
