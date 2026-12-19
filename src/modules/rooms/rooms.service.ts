import { Injectable } from '@nestjs/common';

import RoomsRepository from './rooms.repository.js';
import Room from './rooms.entity.js';
import { RoomsType } from './enum/room.enum.js';
import { CreateRoomDto, RoomResponseDto, RoomsMapper } from './dto/index.js';
import {
  BookingConflictException,
  EntityCreateException,
  EntityNotFoundException,
} from '../../exceptions/index.js';

@Injectable()
class RoomsService {
  constructor(
    private readonly repository: RoomsRepository,
    private readonly mapper: RoomsMapper,
  ) {}

  async createRoom(roomCreateDto: CreateRoomDto): Promise<RoomResponseDto> {
    const existing: Room | null = await this.repository.findRoomByNumber(
      roomCreateDto.number,
    );

    if (existing) {
      throw new EntityCreateException('Room', 'number');
    }

    const entity: Room = this.mapper.mapDtoToEntity(roomCreateDto);
    await this.repository.createRoom(entity);

    return this.mapper.mapRoomEntityToDto(entity); // 32.42
  }

  async getAllRooms(): Promise<RoomResponseDto[]> {
    const rooms: Room[] = await this.repository.findAllRooms();

    return this.mapper.mapEntityListToRoomResponseDtoList(rooms);
  }

  async getEntityById(id: number): Promise<Room> {
    const room: Room | null = await this.repository.findRoomById(id);

    if (!room) {
      throw new EntityNotFoundException('Room', id);
    }

    return room;
  }

  async getRoomById(id: number): Promise<RoomResponseDto> {
    const room: Room = await this.getEntityById(id);

    return this.mapper.mapRoomEntityToDto(room);
  }

  async setRoomType(id: number, typeOfRooms: RoomsType): Promise<void> {
    const updated: boolean = await this.repository.updateRoom(
      { id },
      { type: typeOfRooms },
    );

    if (!updated) {
      throw new EntityNotFoundException('Room', id);
    }
  }

  async bookRoom(id: number): Promise<Room> {
    const room: Room = await this.getEntityById(id);

    // Only one request can change isBooked from false to true
    const booked: boolean = await this.repository.updateRoom(
      { id, isBooked: false },
      { isBooked: true },
    );

    if (!booked) {
      throw new BookingConflictException(`room ${id} is already booked`);
    }

    room.isBooked = true;
    return room;
  }

  async releaseRoom(id: number): Promise<void> {
    await this.repository.updateRoom({ id }, { isBooked: false });
  }

  async deleteRoom(id: number): Promise<void> {
    await this.getEntityById(id);

    // Deletes the room only if it is still free
    const deleted: boolean = await this.repository.deleteRoom({
      id,
      isBooked: false,
    });

    if (!deleted) {
      // 404 if another request has just deleted the room
      await this.getEntityById(id);
      throw new BookingConflictException(
        `room ${id} is booked and cannot be deleted`,
      );
    }
  }
}

export default RoomsService;
