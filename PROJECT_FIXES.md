# AIT Lux Hotel: how to fix the open issues

Updated on 2026-12-19 for the current code on branch `U.S/users-module`, including uncommitted changes. This document only demonstrates the fixes: **no source code was changed.**

**What changed in this version:** the repositories are now plain CRUD. The earlier version added a new repository method for almost every fix. Now one general `update` method per repository replaces them, and the booking rules are in the services.

- **Now**: your code today.
- **Fix**: what to write instead.
- **Why**: the reason.

**How it was checked.** Every "now" result comes from a copy of your current code, running on a temporary in-memory Postgres (PGlite). Every fix was added to a second copy and got the same requests. Type-check, lint and build pass there. Your own database was not used.

**Related files.** This document is complete on its own. Don't copy sections 5.5 and 5.6 of [EXCEPTIONS_AND_VALIDATION.md](EXCEPTIONS_AND_VALIDATION.md): they show the older, larger repositories. [PROJECT_REVIEW.md](PROJECT_REVIEW.md) describes the code of 2026-12-14.

Severity: 🔴 breaks a required feature or a booking rule · 🟠 wrong behaviour · 🟡 optional

---

## 1. Status

### Open

| # | Sev | Where | Problem |
|---|-----|-------|---------|
| B1 | 🔴 | `UsersService.bookRoom` | The result of `linkRoom` is not checked, so one user can still book two rooms |
| B4 | 🔴 | `UsersService.deleteUserById` | Can leave a room booked with no guest |
| B5 | 🔴 | `UsersService.cancelBooking` | Can free a room that another user has just booked |
| B6 | 🟠 | `RoomsService.deleteRoom` | 500 if the room is booked at the same moment |
| C1 | 🔴 | `users.controller.ts:39` | `GET /users/:id` always returns 400 |
| C2 | 🔴 | `users.controller.ts:46` | `PUT /users/:id` always returns 400 |
| C9 | 🟠 | Every id in both controllers | An id above 2147483647 returns 500 |
| D1 | 🟠 | `createRoom`, `createUser` | The same number or email twice at once can return 500 |
| V1 | 🟠 | `CreateRoomDto` | Price `-5` is saved; too large numbers return 500 |
| V4 | 🟠 | `UpdateUsersDto`, `CreateUserDto` | Phone check is incomplete |
| V5 | 🟠 | `CreateUserDto.password` | The character `\u0000` returns 500 |
| V6 | 🟠 | `CreateUserDto.email` | Two accounts with the same email in different letter case |
| V7 | 🟠 | Both user DTOs | The names `"---"` and `"   "` are accepted |
| G1 | 🟠 | Git history, `.env` | The password from GitHub is still in use |
| A1 | 🟠 | Both repositories | Too many special methods; booking rules inside the repository |

Optional items (C8, G5, G8, R8, S1, U23) are in section 7.

### Fixed

| # | What works now |
|---|----------------|
| B2 | Changing the room type no longer cancels a booking (you added `updateRoomType`) |
| B3 | Changing the name no longer cancels a booking (you added `updateUserFields`) |
| Exceptions | `src/exceptions/` exists with the four classes |
| C3–C7, U18, U21, V2, V3, R2, G1 (code) | Fixed before, see the review for their description |

Section 2 replaces `updateRoomType` and `updateUserFields` with the general method. B2 and B3 stay fixed; this was tested.

---

## 2. A1 🟠 smaller repositories

A repository should only create, read, update and delete. Which rows may be changed, and why, is a decision for the service.

All of these methods do the same thing, "update some fields where a condition is true", so **one** method can replace them:

| Method now | Replaced by | Condition is now in |
|------------|-------------|---------------------|
| `updateUserFields` | `updateUser(where, fields)` | `UsersService.updateUser` |
| `linkRoom` | `updateUser(where, fields)` | `UsersService.bookRoom` |
| `updateRoomType` | `updateRoom(where, fields)` | `RoomsService.setRoomType` |
| `markAsBooked` | `updateRoom(where, fields)` | `RoomsService.bookRoom` |
| `markAsFree` | `updateRoom(where, fields)` | `RoomsService.releaseRoom` |
| `deleteRoomById` | `deleteRoom(where)` | `RoomsService.deleteRoom` |
| `UsersRepository.deleteUserById`, `findFreeRooms` | Removed: nothing calls them | |

| Repository | Methods now | After |
|------------|-------------|-------|
| `UsersRepository` | 8 | 6 |
| `RoomsRepository` | 9 | 6 |

The methods `setActive` and `unlinkRoom` from the earlier version of this document are **not needed** any more.

`src/modules/users/users.repository.ts`

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';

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

  // Returns true if a user was changed
  async updateUser(
    where: FindOptionsWhere<User>,
    fields: Partial<User>,
  ): Promise<boolean> {
    const result = await this.repo.update(where, fields);

    return (result.affected ?? 0) > 0;
  }
}

export default UsersRepository;
```

`src/modules/rooms/rooms.repository.ts`

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';

import Room from './rooms.entity.js';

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

  async findRoomById(id: number): Promise<Room | null> {
    return this.repo.findOneBy({ id });
  }

  async findRoomByNumber(number: number): Promise<Room | null> {
    return this.repo.findOneBy({ number });
  }

  // Returns true if a room was changed
  async updateRoom(
    where: FindOptionsWhere<Room>,
    fields: Partial<Room>,
  ): Promise<boolean> {
    const result = await this.repo.update(where, fields);

    return (result.affected ?? 0) > 0;
  }

  // Returns true if a room was deleted
  async deleteRoom(where: FindOptionsWhere<Room>): Promise<boolean> {
    const result = await this.repo.delete(where);

    return (result.affected ?? 0) > 0;
  }
}

export default RoomsRepository;
```

**Why the methods return `true` or `false`:** the service has to know whether a row was really changed. That is how it notices that another request was faster.

**Why not just read, check and `save()`?** It would need even fewer methods, but two requests at the same moment can both pass the check. This is exactly what caused B1–B6. The condition has to be part of the `UPDATE` itself.

**The cost:** `UsersService` now imports `IsNull` from `typeorm`, because "the user has no room" is a condition on the database column. The service knows a little about TypeORM, and in return the repository has no business rules.

---

## 3. Services (B1, B4–B6, D1)

### B1 🔴 one user, two rooms

**Now** (`users.service.ts:128`)

```ts
    try {
      const linked: boolean = await this.repository.linkRoom(userId, roomId);
    } catch (error) {
      await this.roomsService.releaseRoom(roomId);
      throw error;
    }
```

`linkRoom` doesn't throw when it changes nothing: it returns `false`. Nobody looks at `linked`, so the code continues as if the booking had worked. Result of `PUT /users/1/book/1` and `PUT /users/1/book/2` at the same time: both return **200**. The user holds only room 1, and room 2 stays booked with no guest. Lint reports it too: `Variable 'linked' is declared but never used`.

**Fix**

```ts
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
```

**Why:** if `linked` is `false`, the exception goes to the `catch` block, which frees the room. The second request gets 409.

### B4 🔴 and B5 🔴 deleting a user, cancelling a booking

**Now**

- **B4:** if a user books a room while being deleted, the room stays booked with no guest.
- **B5:** user 1 sends "cancel" twice, and user 2 books the room in between. The second cancel marks user 2's room as free.

```ts
  private async unlinkRoomAndSave(user: User): Promise<void> {
    const room: Room | null = user.room;

    user.room = null;
    await this.repository.createUser(user);

    if (room) {
      await this.roomsService.releaseRoom(room.id);
    }
  }
```

**Fix:** `unlinkAndRelease` replaces `unlinkRoomAndSave`.

```ts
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
```

`deleteUserById` and `cancelBooking` both call it; see the complete service below.

**Why:** the room is freed only if this request really took it from the user. When deleting, the user is made inactive **first**. Booking requires `active: true`, so no new booking can appear afterwards.

### B6 🟠 deleting a room

**Now:** if the room is booked between the `isBooked` check and the delete, the foreign key stops the delete, and the answer is 500.

**Fix**

```ts
    // Deletes the room only if it is still free
    const deleted: boolean = await this.repository.deleteRoom({
      id,
      isBooked: false,
    });
```

If `deleted` is `false`, the service throws `BookingConflictException`.

**Why:** the database checks `isBooked` and deletes in one step. The answer is now 409.

### D1 🟠 duplicates at the same moment

**Now:** two parallel `POST /rooms` with the same number return 201 and **500**. `createUser` has the same gap, but its 500 did not appear in the tests.

**Fix:** a new file, `src/utils/is-unique-violation.ts`

```ts
import { QueryFailedError } from 'typeorm';

// 23505 is the Postgres error code "unique_violation"
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === '23505';
```

and in `createRoom`:

```ts
    try {
      await this.repository.createRoom(entity);
    } catch (error) {
      // Another request created the same number after the check above
      if (isUniqueViolation(error)) {
        throw new EntityCreateException('Room', 'number');
      }
      throw error;
    }
```

`createUser` does the same with `'User', 'email'`.

**Why:** both requests look for the number before either of them inserts it, so both find nothing. The `unique` column stops the second insert, and `isUniqueViolation` turns that database error into a 409.

### The complete services

These contain all the fixes above and use your exception classes everywhere.

`src/modules/users/users.service.ts`

```ts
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
```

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
```

---

## 4. Controllers (C1, C2, C9)

**Now** (`users.controller.ts:39` and `:46`)

```ts
    @Param('id', ParseArrayPipe) id: number,
    // ...
    @Param('id', ParseBoolPipe) id: number,
```

**Fix:** add a new file, `src/validation/parse-id.pipe.ts`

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

and use `ParseIdPipe` for **every** `id`, `userId` and `roomId` in both controllers.

```ts
import { ParseIdPipe } from '../../validation/parse-id.pipe.js';

    @Param('id', ParseIdPipe) id: number,
```

Then remove `ParseArrayPipe`, `ParseBoolPipe` and `ParseIntPipe` from the imports. `ParseEnumPipe(RoomsType)` stays as it is.

**Why**

- **C1, C2:** `ParseArrayPipe` expects a list such as `1,2,3`, and `ParseBoolPipe` expects `true` or `false`. Both reject every id.
- **C9:** `ParseIntPipe` would fix C1 and C2, but it accepts `2147483648`. A Postgres `integer` can't hold that number, so the answer is 500. `ParseIdPipe` allows only 1 to 2147483647 and returns 400 for the rest.

---

## 5. Validation

### V1 🟠 `CreateRoomDto`

| Field and value | Now |
|-----------------|-----|
| `pricePerNight: -5` or `0` | 201, saved |
| `pricePerNight: 99.999` | The response says 99.999, the database stores 100.00 |
| `pricePerNight: 100000` | 500 |
| `number` or `numberOfRooms`: `2147483648` | 500 |

**Now**

```ts
  @IsNumber({ maxDecimalPlaces: 3 })
  pricePerNight: number;
```

**Fix** (`src/modules/rooms/dto/requests/create-room.dto.ts`)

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

**Why:** the column is `decimal(7, 2)`, which means two decimal places and at most 99999.99. The DTO has to allow exactly what the column can store.

### V4–V7 🟠 user DTOs

| # | Input | Now |
|---|-------|-----|
| V4 | `UpdateUsersDto`, `newPhone: "call me +4915112345678 now"` | Accepted: `@IsPhoneNumber()` finds a number inside the text |
| V4 | `CreateUserDto`, `phone: "+1234567"` | 201. Your new `@Matches` checks only the format, not whether such a number can exist |
| V5 | A password that contains `\u0000` | 500: Postgres can't store this character in text |
| V6 | `a1@mail.com`, then `A1@MAIL.COM` | Two accounts |
| V7 | The name `"---"` or `"   "` | 201, saved |

**Fix** (`src/modules/users/dto/requests/create-user.dto.ts`)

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

**Fix** (`src/modules/users/dto/requests/update-user.dto.ts`)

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

**Why:** the phone needs **both** decorators. `@Matches` refuses extra text, and `@IsPhoneNumber()` refuses numbers that can't exist. This also removes the current lint warning about the unused `IsPhoneNumber` import.

Names accept only `A–Z`, so `Jürgen` gets 400. If your team wants every alphabet, use this pattern in both DTOs. It was tested with `Jürgen`, `Анна` and `O'Brien`:

```ts
  @Matches(/^\p{L}+(?:[-' ]\p{L}+)*$/u, {
```

---

## 6. G1 🟠 the password on GitHub

`db.ts` is correct now. Two facts remain:

- The old password is still in the Git history, and that branch is on GitHub.
- The password in your `.env` is **the same one**.

**Fix:** change the password in Postgres, then write the new one into `.env`. Git ignores `.env`, so the new password stays on your computer.

```sql
ALTER USER postgres WITH PASSWORD '<new password>';
```

**Why:** deleting the line from `db.ts` doesn't delete it from earlier commits.

---

## 7. Optional (🟡)

### U23 password hashing

The database stores passwords as plain text (`Secret123`). The assignment doesn't ask for hashing, but a real application needs it.

```bash
npm install bcryptjs
```

In `users.service.ts`, `createUser`, before saving:

```ts
import { hash } from 'bcryptjs';

    const entity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);
    entity.password = await hash(usersCreateDto.password, 10);
```

Users created earlier keep their plain-text password, so create the test users again.

### G5 unit tests

`npm test` fails because there are no test files. This file needs no database and works with the services from section 3. All 5 tests pass.

`src/modules/users/users.service.spec.ts`

```ts
import UsersService from './users.service.js';
import UsersRepository from './users.repository.js';
import User from './users.entity.js';
import { UsersMapper } from './dto/index.js';
import RoomsService from '../rooms/rooms.service.js';
import Room from '../rooms/rooms.entity.js';
import { RoomsMapper } from '../rooms/dto/index.js';
import {
  BookingConflictException,
  EntityNotFoundException,
} from '../../exceptions/index.js';

const makeRoom = (id: number): Room =>
  Object.assign(new Room(), { id, number: 100 + id, isBooked: true });

const makeUser = (room: Room | null = null): User =>
  Object.assign(new User(), { id: 1, name: 'Anna', active: true, room });

describe('UsersService', () => {
  const repository = {
    findUserById: vi.fn(),
    findUserByRoomId: vi.fn(),
    updateUser: vi.fn(),
  };
  const roomsService = { bookRoom: vi.fn(), releaseRoom: vi.fn() };
  const service = new UsersService(
    repository as unknown as UsersRepository,
    new UsersMapper(new RoomsMapper()),
    roomsService as unknown as RoomsService,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    repository.findUserByRoomId.mockResolvedValue(null);
  });

  it('books a free room', async () => {
    repository.findUserById.mockResolvedValue(makeUser());
    roomsService.bookRoom.mockResolvedValue(makeRoom(10));
    repository.updateUser.mockResolvedValue(true);

    const result = await service.bookRoom(1, 10);

    expect(result.room?.id).toBe(10);
    expect(roomsService.releaseRoom).not.toHaveBeenCalled();
  });

  it('does not let a user book a second room', async () => {
    repository.findUserById.mockResolvedValue(makeUser(makeRoom(5)));

    await expect(service.bookRoom(1, 10)).rejects.toBeInstanceOf(
      BookingConflictException,
    );
    expect(roomsService.bookRoom).not.toHaveBeenCalled();
  });

  it('frees the room when a parallel request was faster', async () => {
    repository.findUserById.mockResolvedValue(makeUser());
    roomsService.bookRoom.mockResolvedValue(makeRoom(10));
    repository.updateUser.mockResolvedValue(false);

    await expect(service.bookRoom(1, 10)).rejects.toBeInstanceOf(
      BookingConflictException,
    );
    expect(roomsService.releaseRoom).toHaveBeenCalledWith(10);
  });

  it('frees the room when its user is deleted', async () => {
    repository.findUserById.mockResolvedValue(makeUser(makeRoom(10)));
    repository.updateUser.mockResolvedValue(true);

    await service.deleteUserById(1);

    expect(repository.updateUser).toHaveBeenCalledWith(
      { id: 1, active: true },
      { active: false },
    );
    expect(roomsService.releaseRoom).toHaveBeenCalledWith(10);
  });

  it('returns 404 when the user to delete does not exist', async () => {
    repository.updateUser.mockResolvedValue(false);

    await expect(service.deleteUserById(999)).rejects.toBeInstanceOf(
      EntityNotFoundException,
    );
  });
});
```

### S1 fields in Swagger

In `nest-cli.json`, then restart `npm run start:dev`:

```json
  "compilerOptions": {
    "deleteOutDir": true,
    "plugins": ["@nestjs/swagger"]
  }
```

### Smaller items

| # | What to do |
|---|------------|
| C8 | Remove `\| null` from the two `GET :id` return types: the service throws 404 and never returns `null`. Fix the names `cansaleBookingRequest` and `creteRoomDto`. |
| G8 | Lint shows 3 unused names: `NumericType` in `entity.not-found.exception.ts` (delete that import), `linked` (solved by B1) and `IsPhoneNumber` (solved by V4). |
| R8 | If the price should be editable, add an `UpdateRoomDto` and a service method. The repository needs nothing new: `updateRoom` already does it. |
| U14 | `EntityCreateException` says "is already exists"; correct is "already exists". |

U14 (typos in the service messages), U15 (`createUser` and `createRoom` used for updates) and R10 (unused repository methods) are solved by sections 2 and 3.

### Not covered

There is no login: anyone can book, cancel or delete for any user id. The assignment doesn't ask for it, but the API must not be public without it.

---

## 8. Order and checklist

Replace each repository **together with** its service, because the method names change.

| Step | # | Fix | Done |
|------|---|-----|------|
| 1 | G1 | New database password | ☐ |
| 2 | D1, C9 | New files `is-unique-violation.ts` and `parse-id.pipe.ts` | ☐ |
| 3 | A1, B6, D1 | `rooms.repository.ts` and `rooms.service.ts` | ☐ |
| 4 | A1, B1, B4, B5, D1 | `users.repository.ts` and `users.service.ts` | ☐ |
| 5 | C1, C2, C9 | `ParseIdPipe` for every id | ☐ |
| 6 | V1, V4–V7 | The three DTOs | ☐ |
| 7 | | `npm run build` and `npm run lint` | ☐ |
| 8 | 🟡 | Optional items | ☐ |

### Check the data you already have

```sql
-- rooms whose isBooked does not match their guest (B1–B5)
SELECT r.id, r.number, r."isBooked", u.id AS "userId"
FROM room r LEFT JOIN "user" u ON u."roomId" = r.id
WHERE r."isBooked" <> (u.id IS NOT NULL);

-- rooms with a zero or negative price (V1)
SELECT id, number, "pricePerNight" FROM room WHERE "pricePerNight" <= 0;

-- emails with capital letters (V6): the new code does not find them as duplicates
SELECT id, email FROM "user" WHERE email <> lower(email);
```

### Expected answers after the fixes

| Request | Now | After |
|---------|-----|-------|
| `GET /users/1` | 400 | 200 |
| `PUT /users/1` with `{"newName": "Maria"}` | 400 | 200 |
| `GET /rooms/2147483648` | 500 | 400 |
| `POST /rooms` with price `-5` | 201 | 400 |
| `POST /rooms` with price `100000` | 500 | 400 |
| `POST /users` with the name `"---"` | 201 | 400 |
| `POST /users` with `A1@MAIL.COM` when `a1@mail.com` exists | 201 | 409 |
| Two parallel `POST /rooms` with the same number | 201 and 500 | 201 and 409 |
| `PUT /users/1/book/1` and `/users/1/book/2` in parallel | 200 and 200 | 200 and 409 |
| `PUT /users/1/book/1` and `/users/2/book/1` in parallel | 200 and 409 | 200 and 409 |
| `DELETE /rooms/1` while it is booked | 409 | 409 |
| `DELETE /users/1`, then `PUT /users/1/restore` | 200, 200 | 200, 200 |

**One limit of these tests:** PGlite is Postgres built to run inside Node, not a separate server. I am 97% sure that your real Postgres behaves the same.
