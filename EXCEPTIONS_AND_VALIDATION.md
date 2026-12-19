# Exceptions and validation: what is missing and where

Checked on 2026-12-18 against the current files in `src/`, including uncommitted changes. The patterns come from the course project `cohort_83_nestjs_project` (`src/exceptions` and `src/modules/policies`).

**How it was checked.** I copied the project, ran it on a temporary in-memory Postgres (PGlite) and sent real HTTP requests. Then I added the code from section 5 to the copy and sent the same requests again. Your `src/` and your database were not touched. Anything not proven this way is in [section 6](#6-not-certain-or-not-covered) with a percentage.

---

## 1. Fix first: the app does not start

[src/utils/db.ts](src/utils/db.ts) passes the **values** to `getOrThrow()`, which expects the **name** of a variable in `.env`:

```
TypeError: Configuration key "localhost" does not exist
```

Your `.env` already has the right names, so only `db.ts` changes:

```ts
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
export const DBModule = TypeOrmModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    type: 'postgres',
    host: config.getOrThrow<string>('DB_HOST'),
    port: Number(config.getOrThrow<string>('DB_PORT')),
    username: config.getOrThrow<string>('DB_USERNAME'),
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.getOrThrow<string>('DB_NAME'),
    autoLoadEntities: true,
    // Development only: never set DB_SYNCHRONIZE=true in production.
    synchronize: config.get<string>('DB_SYNCHRONIZE') === 'true',
  }),
});
```

**The database password is also in Git.** It is written in `db.ts`, and that commit is on GitHub (`origin/U.S/users-module`). Removing it from the file does not remove it from the history. Change the password in Postgres, and put the new one only in `.env`.

---

## 2. Problems found

### Booking rules can be broken

All of these happen when two requests run at the same time. The cause is the same each time: the code reads a row, checks it, then saves the **whole** row, and so overwrites what another request has just changed.

| # | Function | Requests | Result now | After the fix |
|---|---|---|---|---|
| 1 | `UsersService.bookRoom` | One user books rooms 1 and 2 at once | **200 and 200.** The user holds room 2; room 1 stays booked with no guest | 200 and 409 |
| 2 | `RoomsService.setRoomType` | Change the type while the room is being booked | `isBooked` goes back to `false` although a guest holds the room. Deleting that room then gives 500 | The booking is kept |
| 3 | `UsersService.updateUser` | Change the name while the user is booking | The user loses the room; the room stays booked | The booking is kept |
| 4 | `UsersService.deleteUserById` | Delete a user who is booking | The room stays booked with no guest | The room is freed |
| 5 | `UsersService.cancelBooking` | Cancel twice while another user books the room | The new guest's room is marked free | The second cancel gets 409 |
| 6 | `RoomsService.deleteRoom` | Delete a room while it is being booked | 500 | 409 |

Number 1 happened on the first attempt with two ordinary parallel requests. For 2–6 I made the second request run between the first one's read and write. For 3 I called the service directly, because problem 7 blocks its route.

### Bad input is accepted or gives 500

| # | Where | Input | Result now | After the fix |
|---|---|---|---|---|
| 7 | `GET /users/:id`, `PUT /users/:id` | Any valid id | Always 400: wrong pipes (`ParseArrayPipe`, `ParseBoolPipe`) | 200 |
| 8 | `CreateRoomDto.pricePerNight` | `-5`, `0` | **201, saved** | 400 |
| 9 | `CreateRoomDto.pricePerNight` | `99.999` | The response says 99.999, the database stores 100.00 | 400 |
| 10 | `CreateRoomDto.pricePerNight` | `100000` | 500: the column is `decimal(7,2)` | 400 |
| 11 | `CreateRoomDto.number`, `numberOfRooms` | `2147483648` | 500: too big for a Postgres `integer` | 400 |
| 12 | Every `:id`, `:userId`, `:roomId` | `2147483648` | 500, same reason | 400 |
| 13 | `CreateUserDto.phone` | `"call me +4915112345678 now"` | **201, saved with the text.** `@IsPhoneNumber()` finds a number inside the string | 400 |
| 14 | `CreateUserDto.password`, `phone` | Contains the character `\u0000` | 500: Postgres text can't store it | 400 |
| 15 | `CreateUserDto.email` | `a1@mail.com`, then `A1@MAIL.COM` | Two accounts | 409 |
| 16 | `CreateUserDto.name` | `"---"`, `"   "` | 201, saved | 400 |
| 17 | `createRoom`, `createUser` | The same number or email, twice at once | `createRoom`: 500. `createUser` has the same gap | 409 |

---

## 3. What to take from the course project

| Course file | In the hotel | What to change |
|---|---|---|
| `EntityNotFoundException` | Missing user or room | Return **404**. The course version returns 400 when an id is given. |
| `EntityCreateException` | Duplicate email or room number | Return **409** instead of 400. |
| `EntityUpdateException` | Restoring a user who is already active | Return **409** instead of 400. |
| `PolicyRoleMismatchException` | `BookingConflictException`: an exception for this project's own rule | New name and message. |
| `@Validate(CoverageValidation)`, `@Validate(DatesValidation)` | Not needed | They compare two fields of one DTO. No hotel rule does that. |
| `@Min(1)` on ids in the DTO | `ParseIdPipe` | Hotel ids come from the URL, not the body. `@Min(1)` alone also accepts `1.5`. |
| `getAllActivePolicies` throws when the list is empty | **Don't copy** | An empty list is a normal answer. Keep returning `200 []`. |

Your code already returns 404 and 409 through Nest's built-in exceptions, and those are correct. The custom classes don't fix a bug: they keep the messages in one place and follow the course style. The fixes for the table in section 2 are the validation and the conditional `UPDATE`s.

---

## 4. Which function needs what

### Controllers

| Function | Validation |
|---|---|
| `createUserRequest` | `CreateUserDto` |
| `updateUserRequest` | `ParseIdPipe` + `UpdateUsersDto` |
| `getUserByIdRequest`, `deleteUserRequest`, `restoreUserRequest`, `cansaleBookingRequest` | `ParseIdPipe` |
| `bookRoomRequest` | `ParseIdPipe` on both `userId` and `roomId` |
| `registerRoomRequest` | `CreateRoomDto` |
| `getRoomByIdRequest`, `deleteRoomRequest` | `ParseIdPipe` |
| `setRoomTypeRequest` | `ParseIdPipe` + `ParseEnumPipe(RoomsType)` (already there) |
| `getAllActiveUsersRequest`, `getAllRoomsRequest` | None: no input |

### Services

| Function | Exception | When |
|---|---|---|
| `UsersService.createUser` | `EntityCreateException` 409 | The email exists, also when the database reports it |
| `UsersService.getActiveEntityById`, `getUserById` | `EntityNotFoundException` 404 | Missing or deleted user |
| `UsersService.updateUser` | `EntityNotFoundException` 404 | Missing or deleted user |
| `UsersService.deleteUserById` | `EntityNotFoundException` 404 | Missing or already deleted |
| `UsersService.restoreUserById` | `EntityNotFoundException` 404, `EntityUpdateException` 409 | Missing; already active |
| `UsersService.bookRoom` | `EntityNotFoundException` 404, `BookingConflictException` 409 | No such user or room; the user has a room; the room is taken |
| `UsersService.cancelBooking` | `EntityNotFoundException` 404, `BookingConflictException` 409 | No such user; nothing to cancel |
| `RoomsService.createRoom` | `EntityCreateException` 409 | The number exists, also when the database reports it |
| `RoomsService.getEntityById`, `getRoomById`, `setRoomType` | `EntityNotFoundException` 404 | No such room |
| `RoomsService.bookRoom` | `EntityNotFoundException` 404, `BookingConflictException` 409 | No such room; the room is taken |
| `RoomsService.deleteRoom` | `EntityNotFoundException` 404, `BookingConflictException` 409 | No such room; the room is booked |
| `getAllActiveUsers`, `getAllRooms`, `releaseRoom` | None | Nothing to refuse |

Repositories throw nothing themselves. They return `null` or `false`, and the service chooses the exception.

---

## 5. The code

### 5.1 Exceptions (new folder `src/exceptions/`)

`entity.not-found.exception.ts`

```ts
import { HttpException, HttpStatus } from '@nestjs/common';

export class EntityNotFoundException extends HttpException {
  constructor(entityTitle: string, id: number) {
    super(`${entityTitle} with id ${id} was not found`, HttpStatus.NOT_FOUND);
  }
}
```

`entity.create.exception.ts`

```ts
import { HttpException, HttpStatus } from '@nestjs/common';

export class EntityCreateException extends HttpException {
  constructor(entityTitle: string, fieldTitle: string) {
    super(
      `${entityTitle} create error: this ${fieldTitle} already exists`,
      HttpStatus.CONFLICT,
    );
  }
}
```

`entity.update.exception.ts`

```ts
import { HttpException, HttpStatus } from '@nestjs/common';

export class EntityUpdateException extends HttpException {
  constructor(message: string) {
    super(message, HttpStatus.CONFLICT);
  }
}
```

`booking-conflict.exception.ts`

```ts
import { HttpException, HttpStatus } from '@nestjs/common';

export class BookingConflictException extends HttpException {
  constructor(message: string) {
    super(`Booking error: ${message}`, HttpStatus.CONFLICT);
  }
}
```

`index.ts`

```ts
export { EntityNotFoundException } from './entity.not-found.exception.js';
export { EntityCreateException } from './entity.create.exception.js';
export { EntityUpdateException } from './entity.update.exception.js';
export { BookingConflictException } from './booking-conflict.exception.js';
```

### 5.2 Id validation (new file `src/validation/parse-id.pipe.ts`)

```ts
import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// The largest value of the Postgres "integer" type
export const PG_INT_MAX = 2_147_483_647;

@Injectable()
export class ParseIdPipe implements PipeTransform<unknown, number> {
  transform(value: unknown): number {
    const id = Number(value);

    if (!Number.isInteger(id) || id < 1 || id > PG_INT_MAX) {
      throw new BadRequestException(
        `Id must be an integer from 1 to ${PG_INT_MAX}`,
      );
    }

    return id;
  }
}
```

### 5.3 Duplicate check (new file `src/utils/is-unique-violation.ts`)

`findUserByEmail` and `findRoomByNumber` can't stop two requests that arrive together: both find nothing, and both insert. The `unique` column stops the second insert. This function recognises that error so the service can answer 409 instead of 500.

```ts
import { QueryFailedError } from 'typeorm';

// 23505 is the Postgres error code "unique_violation"
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === '23505';
```

### 5.4 DTOs

`src/modules/rooms/dto/requests/create-room.dto.ts`

```ts
import { IsEnum, IsInt, IsNumber, IsPositive, Max } from 'class-validator';

import { RoomsType } from '../../enum/room.enum.js';
import { PG_INT_MAX } from '../../../../validation/parse-id.pipe.js';

export class CreateRoomDto {
  @IsInt()
  @IsPositive()
  @Max(PG_INT_MAX)
  number: number;

  @IsInt()
  @IsPositive()
  @Max(PG_INT_MAX)
  numberOfRooms: number;

  @IsEnum(RoomsType)
  type: RoomsType;

  // The column is decimal(7, 2): at most 99999.99
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999.99)
  pricePerNight: number;
}
```

`src/modules/users/dto/requests/create-user.dto.ts`

```ts
import { Transform } from 'class-transformer';
import { IsEmail, IsPhoneNumber, Length, Matches } from 'class-validator';

export class CreateUserDto {
  @Length(2, 30)
  @Matches(/^[A-Za-z]+(?:[-' ][A-Za-z]+)*$/, {
    message:
      'Name should contain letters, separated by a single space, dash or apostrophe',
  })
  name: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email: string;

  @Length(8, 20)
  @Matches(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).+$/, {
    message:
      'Password should contain at least one digit, one capital letter and one small letter',
  })
  @Matches(/^\P{Cc}+$/u, {
    message: 'Password should not contain control characters',
  })
  password: string;

  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'Phone should look like +4915112345678, without spaces',
  })
  @IsPhoneNumber()
  phone: string;
}
```

`src/modules/users/dto/requests/update-user.dto.ts`

```ts
import { IsOptional, IsPhoneNumber, Length, Matches } from 'class-validator';

export class UpdateUsersDto {
  @IsOptional()
  @Length(2, 30)
  @Matches(/^[A-Za-z]+(?:[-' ][A-Za-z]+)*$/, {
    message:
      'Name should contain letters, separated by a single space, dash or apostrophe',
  })
  newName?: string;

  @IsOptional()
  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'Phone should look like +4915112345678, without spaces',
  })
  @IsPhoneNumber()
  newPhone?: string;
}
```

### 5.5 Repositories

The new methods write **only the columns they change**, and put the condition in the `WHERE`. They return `true` if a row was changed. This is what you already do in `markAsBooked`.

`src/modules/rooms/rooms.repository.ts`

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import Room from './rooms.entity.js';
import { RoomsType } from './enum/room.enum.js';

@Injectable()
class RoomsRepository {
  constructor(
    @InjectRepository(Room)
    private readonly repo: Repository<Room>,
  ) {}

  async createRoom(room: Room): Promise<Room> {
    return this.repo.save(room);
  }

  async findAllRooms(): Promise<Room[]> {
    return this.repo.find();
  }

  async findFreeRooms(): Promise<Room[]> {
    return this.repo.find({ where: { isBooked: false } });
  }

  async findRoomById(id: number): Promise<Room | null> {
    return this.repo.findOneBy({ id });
  }

  async findRoomByNumber(number: number): Promise<Room | null> {
    return this.repo.findOneBy({ number });
  }

  // Writes only "type", so it can't overwrite isBooked
  async updateRoomType(id: number, type: RoomsType): Promise<boolean> {
    const result = await this.repo.update({ id }, { type });

    return (result.affected ?? 0) > 0;
  }

  async markAsBooked(id: number): Promise<boolean> {
    const result = await this.repo.update(
      { id, isBooked: false },
      { isBooked: true },
    );

    return (result.affected ?? 0) > 0;
  }

  async markAsFree(id: number): Promise<void> {
    await this.repo.update({ id }, { isBooked: false });
  }

  // Deletes the room only if it is still free
  async deleteRoomById(id: number): Promise<boolean> {
    const result = await this.repo.delete({ id, isBooked: false });

    return (result.affected ?? 0) > 0;
  }
}

export default RoomsRepository;
```

`src/modules/users/users.repository.ts` (the unused hard delete `deleteUserById` is removed)

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';

import User from './users.entity.js';

@Injectable()
class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
  ) {}

  async createUser(user: User): Promise<User> {
    return this.repo.save(user);
  }

  async findAllActiveUsers(): Promise<User[]> {
    return this.repo.find({
      where: { active: true },
      relations: { room: true },
    });
  }

  async findUserById(id: number): Promise<User | null> {
    return this.repo.findOne({
      where: { id },
      relations: { room: true },
    });
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return this.repo.findOne({ where: { email } });
  }

  async findUserByRoomId(roomId: number): Promise<User | null> {
    return this.repo.findOne({
      where: { room: { id: roomId } },
      relations: { room: true },
    });
  }

  // Writes only name and phone, so it can't overwrite the booking
  async updateUserFields(
    id: number,
    fields: Pick<User, 'name' | 'phone'>,
  ): Promise<boolean> {
    const result = await this.repo.update({ id, active: true }, fields);

    return (result.affected ?? 0) > 0;
  }

  // Changes "active" only if it has the opposite value now
  async setActive(id: number, active: boolean): Promise<boolean> {
    const result = await this.repo.update({ id, active: !active }, { active });

    return (result.affected ?? 0) > 0;
  }

  // Links the room only if the user is active and has no room yet
  async linkRoom(userId: number, roomId: number): Promise<boolean> {
    const result = await this.repo.update(
      { id: userId, active: true, room: IsNull() },
      { room: { id: roomId } },
    );

    return (result.affected ?? 0) > 0;
  }

  // Unlinks the room only if the user still holds exactly this room
  async unlinkRoom(userId: number, roomId: number): Promise<boolean> {
    const result = await this.repo.update(
      { id: userId, room: { id: roomId } },
      { room: null },
    );

    return (result.affected ?? 0) > 0;
  }
}

export default UsersRepository;
```

### 5.6 Services

`src/modules/rooms/rooms.service.ts`

```ts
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
import { isUniqueViolation } from '../../utils/is-unique-violation.js';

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

    try {
      await this.repository.createRoom(entity);
    } catch (error) {
      // Another request created the same number after the check above
      if (isUniqueViolation(error)) {
        throw new EntityCreateException('Room', 'number');
      }
      throw error;
    }

    return this.mapper.mapRoomEntityToDto(entity);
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
    const booked: boolean = await this.repository.markAsBooked(id);

    if (!booked) {
      throw new BookingConflictException(`room ${id} is already booked`);
    }

    room.isBooked = true;
    return room;
  }

  async releaseRoom(id: number): Promise<void> {
    await this.repository.markAsFree(id);
  }

  async deleteRoom(id: number): Promise<void> {
    await this.getEntityById(id);
    const deleted: boolean = await this.repository.deleteRoomById(id);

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
```

`src/modules/users/users.service.ts`

```ts
import { Injectable } from '@nestjs/common';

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
import { isUniqueViolation } from '../../utils/is-unique-violation.js';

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

    const entity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);

    try {
      await this.repository.createUser(entity);
    } catch (error) {
      // Another request registered the same email after the check above
      if (isUniqueViolation(error)) {
        throw new EntityCreateException('User', 'email');
      }
      throw error;
    }

    return this.mapper.mapEntityToUsersResponseDto(entity);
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

    const updated: boolean = await this.repository.updateUserFields(id, {
      name: updateDto.newName ?? user.name,
      phone: updateDto.newPhone ?? user.phone,
    });

    if (!updated) {
      throw new EntityNotFoundException('User', id);
    }

    return this.getUserById(id);
  }

  async deleteUserById(id: number): Promise<void> {
    const deactivated: boolean = await this.repository.setActive(id, false);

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

    const restored: boolean = await this.repository.setActive(id, true);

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
      const linked: boolean = await this.repository.linkRoom(userId, roomId);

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
    const unlinked: boolean = await this.repository.unlinkRoom(userId, roomId);

    if (unlinked) {
      await this.roomsService.releaseRoom(roomId);
    }

    return unlinked;
  }
}

export default UsersService;
```

### 5.7 Controllers

Only the pipes and imports change.

`src/modules/rooms/rooms.controller.ts`

```ts
import {
  Controller,
  Post,
  Delete,
  Param,
  HttpCode,
  HttpStatus,
  Body,
  Get,
  ParseEnumPipe,
  Put,
} from '@nestjs/common';

import RoomsService from './rooms.service.js';
import { ParseIdPipe } from '../../validation/parse-id.pipe.js';

import { CreateRoomDto, RoomResponseDto } from './dto/index.js';
import { RoomsType } from './enum/room.enum.js';

@Controller('rooms')
class RoomsController {
  constructor(private readonly service: RoomsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async registerRoomRequest(
    @Body() creteRoomDto: CreateRoomDto,
  ): Promise<RoomResponseDto> {
    return await this.service.createRoom(creteRoomDto);
  }

  @Get()
  async getAllRoomsRequest(): Promise<RoomResponseDto[]> {
    return await this.service.getAllRooms();
  }

  @Get(':id')
  async getRoomByIdRequest(
    @Param('id', ParseIdPipe) id: number,
  ): Promise<RoomResponseDto | null> {
    return await this.service.getRoomById(id);
  }

  @Put(':id/type/:roomType')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setRoomTypeRequest(
    @Param('id', ParseIdPipe) id: number,
    @Param('roomType', new ParseEnumPipe(RoomsType)) roomType: RoomsType,
  ): Promise<void> {
    await this.service.setRoomType(id, roomType);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteRoomRequest(@Param('id', ParseIdPipe) id: number): Promise<void> {
    await this.service.deleteRoom(id);
  }
}

export default RoomsController;
```

`src/modules/users/users.controller.ts`

```ts
import {
  Post,
  Put,
  Param,
  Get,
  HttpCode,
  HttpStatus,
  Delete,
  Body,
  Controller,
} from '@nestjs/common';

import UsersService from './users.service.js';
import { ParseIdPipe } from '../../validation/parse-id.pipe.js';

import { CreateUserDto, UpdateUsersDto, UserResponseDto } from './dto/index.js';

@Controller('users')
class UsersController {
  constructor(private readonly service: UsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createUserRequest(
    @Body() userCreate: CreateUserDto,
  ): Promise<UserResponseDto> {
    return await this.service.createUser(userCreate);
  }

  @Get()
  async getAllActiveUsersRequest(): Promise<UserResponseDto[]> {
    return await this.service.getAllActiveUsers();
  }

  @Get(':id')
  async getUserByIdRequest(
    @Param('id', ParseIdPipe) id: number,
  ): Promise<UserResponseDto | null> {
    return await this.service.getUserById(id);
  }

  @Put(':id')
  async updateUserRequest(
    @Param('id', ParseIdPipe) id: number,
    @Body() updateUserDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    return await this.service.updateUser(id, updateUserDto);
  }

  @Delete(':id')
  async deleteUserRequest(@Param('id', ParseIdPipe) id: number): Promise<void> {
    await this.service.deleteUserById(id);
  }

  @Put(':id/restore')
  async restoreUserRequest(
    @Param('id', ParseIdPipe) id: number,
  ): Promise<UserResponseDto> {
    return await this.service.restoreUserById(id);
  }

  @Put(':userId/book/:roomId')
  async bookRoomRequest(
    @Param('userId', ParseIdPipe) userId: number,
    @Param('roomId', ParseIdPipe) roomId: number,
  ): Promise<UserResponseDto> {
    return await this.service.bookRoom(userId, roomId);
  }

  @Put(':userId/cancel-booking')
  async cansaleBookingRequest(
    @Param('userId', ParseIdPipe) userId: number,
  ): Promise<UserResponseDto> {
    return await this.service.cancelBooking(userId);
  }
}

export default UsersController;
```

`main.ts` needs no change: `transform: true` and `whitelist: true` are already right. `whitelist` was tested too: `isBooked: true` or `active: false` in the body is ignored.

---

## 6. Not certain or not covered

| Statement | How sure |
|---|---|
| The fixes work the same on your real Postgres. They were tested on PGlite, which is Postgres built to run inside Node. | 97% |
| Lower-casing emails is safe. The standard allows case-sensitive names before the `@`, but mail providers practically never use them. | 95% |
| 404 and 409 are better than the course's 400. They match the meaning of these HTTP codes. If your teacher requires 400, change only the status in the exception classes. | 95% for the codes; I can't know the teacher's requirement |
| If the server crashes between the two writes of a booking, a room can stay booked with no guest. A database transaction would prevent it. Not tested. | 95% |

Real problems that exceptions and validation can't solve:

- **There is no login.** No route has a guard, so anyone can book, cancel or delete for any user id.
- **Passwords are stored as plain text.** See U23 in [PROJECT_FIXES.md](PROJECT_FIXES.md).

A decision for your team: names accept only `A–Z` letters, so `Jürgen` gets 400. To allow every alphabet, use `/^\p{L}+(?:[-' ]\p{L}+)*$/u` in both DTOs (this variant was not run).

---

## 7. Order of work

1. Fix `db.ts` and change the database password.
2. Add `src/exceptions/`, `src/validation/` and `is-unique-violation.ts`.
3. Replace the DTOs and controllers.
4. Replace each repository **together with** its service, because the method names changed.
5. Run `npm run build` and `npm run lint`.
6. Look for bad rows that are already saved:

```sql
-- emails with capital letters: the new code will not find them as duplicates
SELECT id, email FROM "user" WHERE email <> lower(email);

-- rooms whose isBooked does not match their guest
SELECT r.id, r.number, r."isBooked", u.id AS "userId"
FROM room r LEFT JOIN "user" u ON u."roomId" = r.id
WHERE r."isBooked" <> (u.id IS NOT NULL);

-- rooms with a zero or negative price
SELECT id, number, "pricePerNight" FROM room WHERE "pricePerNight" <= 0;
```
