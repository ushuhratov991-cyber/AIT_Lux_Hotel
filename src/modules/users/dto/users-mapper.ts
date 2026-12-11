import { Injectable } from '@nestjs/common';

import RoomsMapper from '../../rooms/dto/rooms-mapper.js';
import { CreateUserDto } from './requests/create-users.dto.js';
import { UserResponseDto } from './responses/users-response.dto.js';
import User from '../users.entity.js';

@Injectable()
class UsersMapper {
  constructor(private readonly roomsMapper: RoomsMapper) {}

  mapUserCreateDtoToEntity(userSaveDto: CreateUserDto): User {
    const entity: User = new User();

    entity.name = userSaveDto.name;
    entity.email = userSaveDto.email;
    entity.password = userSaveDto.password;
    entity.phone = userSaveDto.phone;
    entity.active = true;
    entity.room = null; 

    return entity;
  }

  mapEntityToUsersResponseDto(entity: User): UserResponseDto {
    const userResponseDto: UserResponseDto = new UserResponseDto();

    userResponseDto.id = entity.id;
    userResponseDto.name = entity.name;
    userResponseDto.email = entity.email;
    userResponseDto.phone = entity.phone;
    userResponseDto.active = entity.active;
    userResponseDto.room = entity.room
      ? this.roomsMapper.mapRoomEntityToDto(entity.room)
      : null;

    return userResponseDto;
  }

  mapEntityListToUsersResponseDtoList(entityList: User[]): UserResponseDto[] {
    return entityList.map((user: User) =>
      this.mapEntityToUsersResponseDto(user),
    );
  }
}

export default UsersMapper;
