import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
import { UserRole } from './enum/user-role.enum.js';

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
      throw new ConflictException(
        `User with email ${usersCreateDto.email} already exists`,
      );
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
      throw new NotFoundException(`User ${id} was not found active`);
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

    if (updateDto.newName) {
      user.name = updateDto.newName;
    }

    if (updateDto.newPhone) {
      user.phone = updateDto.newPhone;
    }

    const saved: User = await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }

  async deleteUserById(id: number): Promise<void> {
    const userDelete: User = await this.getActiveEntityById(id);

    userDelete.active = false;
    await this.unlinkRoomAndSave(userDelete);
  }

  async restoreUserById(id: number): Promise<UserResponseDto> {
    const userRestore: User | null = await this.repository.findUserById(id);

    if (!userRestore) {
      throw new NotFoundException(`User with id ${id} was nnot found`);
    }

    if (userRestore.active) {
      throw new ConflictException(`User with id ${id} is already active`);
    }

    userRestore.active = true;
    const saved: User = await this.repository.createUser(userRestore);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }

   async setUserRole(id: number, type: UserRole): Promise<void> {
    const user: User = await this.getActiveEntityById(id);

    if (user) {
      user.userType = type;
      await this.repository.createUser(user);
    }
  }

  async bookRoom(userId: number, roomId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    //Один пользователь может забронировать только одну комнату
    if (user.room) {
      throw new ConflictException(
        `User with id ${userId} already has a booked room`,
      );
    }

    //Одна комната может быть забронирована только одним пользователем.
    const owner: User | null = await this.repository.findUserByRoomId(roomId);

    if (owner) {
      throw new ConflictException(`Room with id ${roomId} is alredy booked`);
    }

    const room: Room = await this.roomsService.bookRoom(roomId);

    user.room = room;

    try {
      await this.repository.createUser(user);
    } catch (error) {
      await this.roomsService.releaseRoom(roomId);
      throw error;
    }

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  private async unlinkRoomAndSave(user: User): Promise<void> {
    const room: Room | null = user.room;

    user.room = null;
    await this.repository.createUser(user);

    if (room) {
      await this.roomsService.releaseRoom(room.id);
    }
  }

  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    if (!user.room) {
      throw new ConflictException(
        `User with id ${userId} has not booked a room`,
      );
    }

    await this.unlinkRoomAndSave(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }
}

export default UsersService;
