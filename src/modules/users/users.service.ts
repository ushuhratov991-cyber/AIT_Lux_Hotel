import { Injectable } from '@nestjs/common';
import { IsNull } from 'typeorm';

import UsersRepository from './users.repository.js';
import User from './users.entity.js';
import RoomsService from '../rooms/rooms.service.js';
import Room from '../rooms/rooms.entity.js';
import {
  CreateUserDto,
  UpdateUsersDto,
  UserResponseDto,
  UsersMapper,
} from './dto/index.js';
import {
  BookingConflictException,
  EntityCreateException,
  EntityNotFoundException,
  EntityUpdateException,
} from '../../exceptions/index.js';

@Injectable()
class UsersService {
  constructor(
    private readonly repository: UsersRepository,
    private readonly mapper: UsersMapper,
    private readonly roomsService: RoomsService,
  ) {}

  async createUser(usersCreateDto: CreateUserDto): Promise<UserResponseDto> {
    const existing: User | null = await this.repository.findUserByEmail(
      usersCreateDto.email,
    );

    if (existing) {
      throw new EntityCreateException('User', 'email');
    }

    const entitity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);
    await this.repository.createUser(entitity);

    return this.mapper.mapEntityToUsersResponseDto(entitity);
  }

  async getAllActiveUsers(): Promise<UserResponseDto[]> {
    const users: User[] = await this.repository.findAllActiveUsers();

    return this.mapper.mapEntityListToUsersResponseDtoList(users);
  }

  async getActiveEntityById(id: number): Promise<User> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user || !user.active) {
      throw new EntityNotFoundException('User', id);
    }

    return user;
  }

  async getUserById(id: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(id);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async updateUser(
    id: number,
    updateDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(id);

    // Writes only name and phone, so it cannot overwrite the booking
    const updated: boolean = await this.repository.updateUser(
      { id, active: true },
      {
        name: updateDto.newName ?? user.name,
        phone: updateDto.newPhone ?? user.phone,
      },
    );

    if (!updated) {
      throw new EntityNotFoundException('User', id);
    }

    return this.getUserById(id);
  }

  async deleteUserById(id: number): Promise<void> {
    const deactivated: boolean = await this.repository.updateUser(
      { id, active: true },
      { active: false },
    );

    if (!deactivated) {
      throw new EntityNotFoundException('User', id);
    }

    // Read the room after deactivation: an inactive user can't book a new one
    const user: User | null = await this.repository.findUserById(id);

    if (user?.room) {
      await this.unlinkAndRelease(id, user.room.id);
    }
  }

  async restoreUserById(id: number): Promise<UserResponseDto> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user) {
      throw new EntityNotFoundException('User', id);
    }

    const restored: boolean = await this.repository.updateUser(
      { id, active: false },
      { active: true },
    );

    if (!restored) {
      throw new EntityUpdateException(`User with id ${id} is already active`);
    }

    return this.getUserById(id);
  }

  async bookRoom(userId: number, roomId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    // One user can book only one room
    if (user.room) {
      throw new BookingConflictException(`user ${userId} already has a room`);
    }

    // One room can be booked by only one user
    const owner: User | null = await this.repository.findUserByRoomId(roomId);

    if (owner) {
      throw new BookingConflictException(`room ${roomId} is already booked`);
    }

    const room: Room = await this.roomsService.bookRoom(roomId);

    try {
      // Links the room only if the user is active and still has no room
      const linked: boolean = await this.repository.updateUser(
        { id: userId, active: true, room: IsNull() },
        { room },
      );

      if (!linked) {
        throw new BookingConflictException(
          `user ${userId} already has a room or is not active`,
        );
      }
    } catch (error) {
      await this.roomsService.releaseRoom(roomId);
      throw error;
    }

    user.room = room;
    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    if (!user.room || !(await this.unlinkAndRelease(userId, user.room.id))) {
      throw new BookingConflictException(`user ${userId} has no booked room`);
    }

    user.room = null;
    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  // Frees the room only if this call really took it from the user
  private async unlinkAndRelease(
    userId: number,
    roomId: number,
  ): Promise<boolean> {
    const unlinked: boolean = await this.repository.updateUser(
      { id: userId, room: { id: roomId } },
      { room: null },
    );

    if (unlinked) {
      await this.roomsService.releaseRoom(roomId);
    }

    return unlinked;
  }
}

export default UsersService;
