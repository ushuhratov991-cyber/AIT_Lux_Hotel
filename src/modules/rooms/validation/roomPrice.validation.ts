import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { CreateRoomDto } from '../dto/index.js';
import { RoomsType } from '../enum/room.enum.js';

@ValidatorConstraint({
  name: 'isRoomPriceValid',
})
export class RoomPriceValidation implements ValidatorConstraintInterface {
  validate(roomPrice: number, args: ValidationArguments): boolean {
    const createRoomDto: CreateRoomDto = args.object as CreateRoomDto;

    if (
      createRoomDto.type === RoomsType.STANDARD &&
      createRoomDto.numberOfRooms >= 3
    ) {
      return roomPrice >= 900;
    } else if (createRoomDto.type === RoomsType.STANDARD) {
      return roomPrice >= 500;
    }

    if (createRoomDto.type === RoomsType.PREMIUM && createRoomDto.numberOfRooms >= 3) {
      return roomPrice >= 1400;
    } else if (createRoomDto.type === RoomsType.PREMIUM) {
      return roomPrice >= 1000;
    }

    if (createRoomDto.type === RoomsType.LUX && createRoomDto.numberOfRooms >= 3) {
      return roomPrice >= 2000;
    }else if (createRoomDto.type === RoomsType.LUX) {
      return roomPrice >= 1500;
    }

    return false;
  }
}
