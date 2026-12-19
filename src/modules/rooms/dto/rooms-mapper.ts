import { Injectable } from '@nestjs/common';
import Room from '../rooms.entity.js';
import { CreateRoomDto } from './requests/create-room.dto.js';
import { RoomResponseDto } from './responses/rooms-response.dto.js';

@Injectable()
class RoomsMapper {
  mapDtoToEntity(createRoomDto: CreateRoomDto): Room {
    const roomEntity: Room = new Room();

    roomEntity.number = createRoomDto.number;
    roomEntity.numberOfRooms = createRoomDto.numberOfRooms;
    roomEntity.pricePerNight = createRoomDto.pricePerNight;
    roomEntity.type = createRoomDto.type;
    roomEntity.isBooked = false;

    return roomEntity;
  }

  mapRoomEntityToDto(entity: Room): RoomResponseDto {
    const roomResponseDto: RoomResponseDto = new RoomResponseDto();

    roomResponseDto.id = entity.id;
    roomResponseDto.number = entity.number;
    roomResponseDto.numberOfRooms = entity.numberOfRooms;
    roomResponseDto.pricePerNight = Number(entity.pricePerNight);
    roomResponseDto.type = entity.type;
    roomResponseDto.isBooked = entity.isBooked;

    return roomResponseDto;
  }

  mapEntityListToRoomResponseDtoList(entityList: Room[]): RoomResponseDto[] {
    return entityList.map((entity: Room) => this.mapRoomEntityToDto(entity));
  }
}

export default RoomsMapper;
