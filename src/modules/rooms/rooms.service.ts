import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import RoomsRepository from './rooms.repository.js';
import Room from './rooms.entity.js';
import { RoomsType } from './enum/room.enum.js';

import { CreateRoomDto, RoomResponseDto, RoomsMapper } from './dto/index.js';
import { EntityNotFoundException } from '../../exceptions/index.js';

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
      throw new ConflictException(
        `Room with number ${roomCreateDto.number} is already exists`,
      );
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
      throw new NotFoundException(`Room with id ${id} was not found`);
    }

    return room;
  }

  async getRoomById(id: number): Promise<RoomResponseDto> {
    const room: Room = await this.getEntityById(id);

    return this.mapper.mapRoomEntityToDto(room);
  }

  async setRoomType(id: number, typeOfRooms: RoomsType): Promise<void> {
    const updated: boolean = await this.repository.updateRoomType(
      id,
      typeOfRooms,
    );

    if (!updated) {
      throw new EntityNotFoundException('Room', id);
    }
  }

  async bookRoom(id: number): Promise<Room> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new ConflictException(`Room with id ${id} is already booked`);
    }

    const booked: boolean = await this.repository.markAsBooked(id);

    if (!booked) {
      throw new ConflictException(`Room with id ${id} is alreadsy booked`);
    }

    room.isBooked = true;
    return room;
  }

  async releaseRoom(id: number): Promise<void> {
    await this.repository.markAsFree(id);
  }

  async deleteRoom(id: number): Promise<void> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new ConflictException(
        `Room with id ${id} is booked and cannnot be deleted`,
      );
    }

    await this.repository.deleteRoomById(id);
  }
}

export default RoomsService;
