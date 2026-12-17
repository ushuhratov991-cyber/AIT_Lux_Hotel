# AIT Lux Hotel: how to fix the open issues

This document shows the fix for every issue that is still open in [PROJECT_REVIEW.md](PROJECT_REVIEW.md) (2026-12-14). It only demonstrates: **no source code was changed.** Fixes for issues you have already solved were removed.

- **Now**: your code today.
- **Fix**: what to write instead.
- **Why**: the reason.

Ground rules:

- The entity fields stay exactly as the task defines them.
- The method names in your repositories (`createUser`, `createRoom`) are kept, so you can paste each fix on its own.
- 🟡 items are optional.

All fixes were tested together in a separate copy with a temporary Postgres: type-check, lint, build, 4 unit tests and real HTTP requests to the routes.

---

## 1. Controllers

### The new addresses

| Action | Now | Fix |
|--------|-----|-----|
| Get a user | `GET /users/:id` | same address, other pipe |
| Update a user | `PUT /users/:updateId` | `PUT /users/:id` |
| Restore a user | `PUT /users/:resontoreId` | `PUT /users/:id/restore` |
| Book a room | `PUT /users/:userId/:roomId` | `PUT /users/:userId/book/:roomId` |
| Cancel a booking | `PUT /users/:userId` | `PUT /users/:userId/cancel-booking` |
| Change the room type | `PUT /rooms/:roomsId/set-roomType/:room-type` | `PUT /rooms/:id/type/:roomType` |
| Book or release without a user | `PUT /rooms/:bookingId`, `PUT /rooms/:roomReleaseId` | removed |

If a frontend already uses the old booking address, it has to be updated too.

### C1 🔴 and C2 🔴 wrong pipes

**Now** (`users.controller.ts`)

```ts
    @Param('id', ParseArrayPipe) id: number,
    // ...
    @Param('updateId', ParseBoolPipe) updateId: number,
```

**Fix**

```ts
    @Param('id', ParseIntPipe) id: number,
```

**Why:** the pipe must match the type you want. An id is an integer, so it is always `ParseIntPipe`. `ParseArrayPipe` is for lists such as `1,2,3`, and `ParseBoolPipe` is for `true` / `false`.

### C3 🔴 several routes with one address

**Now**

```ts
  @Put(':updateId')     // PUT /users/1
  @Put(':resontoreId')  // PUT /users/1
  @Put(':userId')       // PUT /users/1
```

**Fix**

```ts
  @Put(':id')                     // PUT /users/1
  @Put(':id/restore')             // PUT /users/1/restore
  @Put(':userId/cancel-booking')  // PUT /users/1/cancel-booking
```

**Why:** `:updateId` is only a name for "any text here". When `PUT /users/1` arrives, Nest takes the first route that fits and never looks at the others. A fixed word such as `restore` makes the addresses different.

The booking route gets a fixed word too. `PUT /users/:userId/:roomId` would also match `/users/1/restore`, so whether restore worked would depend on the order of the methods. With `/book/` the order does not matter.

### C4 🔴 parameter names must be identical

**Now**

```ts
  @Put(':resontoreId')
  // ...
    @Param('restoreId', ParseIntPipe) restoreId: number,
```

**Fix**

```ts
  @Put(':id/restore')
  // ...
    @Param('id', ParseIntPipe) id: number,
```

**Why:** `@Param('x')` reads the part of the address called `:x`. If the names differ, the value is `undefined`. Using the short name `id` everywhere makes this mistake less likely.

### C5 🔴 no dash in a parameter name

**Now** (`rooms.controller.ts`)

```ts
  @Put(':roomsId/set-roomType/:room-type')
  // ...
    @Param('roomId', ParseIntPipe) roomId: number,
    @Param('room-type', new ParseEnumPipe(RoomsType)) type: RoomsType,
```

**Fix**

```ts
  @Put(':id/type/:roomType')
  // ...
    @Param('id', ParseIntPipe) id: number,
    @Param('roomType', new ParseEnumPipe(RoomsType)) roomType: RoomsType,
```

**Why:** a parameter name may contain only letters, digits and `_`. Dashes are fine in the fixed parts, such as `cancel-booking`. `ParseEnumPipe` was already the right choice.

### C6 🔴 and C7 🟠 booking in the rooms controller

**Now** (`rooms.controller.ts`)

```ts
  @Put(':bookingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async bookRoomRequest(/* ... */): Promise<Room> { /* ... */ }

  @Put(':roomReleaseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async roomReleaseRequest(/* ... */): Promise<void> { /* ... */ }
```

**Fix:** delete both methods and the `Room` import. **Keep** `bookRoom()` and `releaseRoom()` in `rooms.service.ts`, because `UsersService` uses them.

**Why:** a booking always has two sides, `user.room` and `room.isBooked`. `UsersService.bookRoom` and `cancelBooking` change both. These two routes change only `isBooked`, so the two sides no longer agree.

If your database already has rooms booked this way, this query finds them:

```sql
SELECT * FROM room WHERE "isBooked" = true
  AND id NOT IN (SELECT "roomId" FROM "user" WHERE "roomId" IS NOT NULL);
```

### The complete controllers

These also fix C8 (types and typos), and successful deletes now return 204, because they have no body.

`src/modules/users/users.controller.ts`

```ts
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';

import UsersService from './users.service.js';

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
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return await this.service.getUserById(id);
  }

  @Put(':id')
  async updateUserRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    return await this.service.updateUser(id, updateUserDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteUserRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteUserById(id);
  }

  @Put(':id/restore')
  async restoreUserRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return await this.service.restoreUserById(id);
  }

  @Put(':userId/book/:roomId')
  async bookRoomRequest(
    @Param('userId', ParseIntPipe) userId: number,
    @Param('roomId', ParseIntPipe) roomId: number,
  ): Promise<UserResponseDto> {
    return await this.service.bookRoom(userId, roomId);
  }

  @Put(':userId/cancel-booking')
  async cancelBookingRequest(
    @Param('userId', ParseIntPipe) userId: number,
  ): Promise<UserResponseDto> {
    return await this.service.cancelBooking(userId);
  }
}

export default UsersController;
```

`src/modules/rooms/rooms.controller.ts`

```ts
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';

import RoomsService from './rooms.service.js';

import { CreateRoomDto, RoomResponseDto } from './dto/index.js';
import { RoomsType } from './enum/room.enum.js';

@Controller('rooms')
class RoomsController {
  constructor(private readonly service: RoomsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async registerRoomRequest(
    @Body() createRoomDto: CreateRoomDto,
  ): Promise<RoomResponseDto> {
    return await this.service.createRoom(createRoomDto);
  }

  @Get()
  async getAllRoomsRequest(): Promise<RoomResponseDto[]> {
    return await this.service.getAllRooms();
  }

  @Get(':id')
  async getRoomByIdRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RoomResponseDto> {
    return await this.service.getRoomById(id);
  }

  @Put(':id/type/:roomType')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setRoomTypeRequest(
    @Param('id', ParseIntPipe) id: number,
    @Param('roomType', new ParseEnumPipe(RoomsType)) roomType: RoomsType,
  ): Promise<void> {
    await this.service.setRoomType(id, roomType);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRoomRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteRoom(id);
  }
}

export default RoomsController;
```

---

## 2. Deleting a user (U18 🔴, U21 🟠)

File: `src/modules/users/users.service.ts`

**Now**

```ts
  async deleteUserById(id: number): Promise<void> {
    const userDelete: User | null = await this.repository.findUserById(id);

    if (userDelete) {
      userDelete.active = false;
      await this.repository.createUser(userDelete);
    }
  }
```

**Fix**

```ts
  async deleteUserById(id: number): Promise<void> {
    const user: User = await this.getActiveEntityById(id);

    user.active = false;
    await this.unlinkRoomAndSave(user);
  }
```

**Why:** you already have both helpers. `getActiveEntityById` throws 404 if the user does not exist or is already deleted. `unlinkRoomAndSave` saves the user and frees the room, the same as in `cancelBooking`.

A restored user comes back **without** a room, because someone else may have booked it in the meantime.

---

## 3. Validation

### V1 🟠 `CreateRoomDto`

`src/modules/rooms/dto/requests/create-room.dto.ts`

```ts
import { IsEnum, IsInt, IsNumber, IsPositive, Max } from 'class-validator';

import { RoomsType } from '../../enum/room.enum.js';

export class CreateRoomDto {
  @IsInt()
  @IsPositive()
  number: number;

  @IsInt()
  @IsPositive()
  numberOfRooms: number;

  @IsEnum(RoomsType)
  type: RoomsType;

  // decimal(7,2) in the entity can hold at most 99999.99
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999.99)
  pricePerNight: number;
}
```

**Why:** wrong data now gets a 400 with a clear message, instead of a 500 or a room with number `-5`. `@Max(99999.99)` is the largest price that fits into `decimal(7,2)`; a larger one would be a database error.

### V2 🟠 `UpdateUsersDto`

**Now:** `newName?` and `newPhone?` without `@IsOptional()`. **Fix:**

`src/modules/users/dto/requests/update-users.dto.ts`

```ts
import { IsOptional, IsPhoneNumber, Length, Matches } from 'class-validator';

export class UpdateUsersDto {
  @IsOptional()
  @Length(2, 30)
  @Matches(/^[A-Za-z\-' ]+$/, {
    message:
      'Name should contain only capital and small letters,space, dashes and apostrophes',
  })
  newName?: string;

  @IsOptional()
  @IsPhoneNumber()
  newPhone?: string;
}
```

**Why:** the `?` exists only in TypeScript. class-validator does not see it and needs `@IsOptional()`.

`@IsOptional()` also lets `null` through, so change the two checks in `users.service.ts` `updateUser`:

```ts
    if (updateDto.newName) {
      user.name = updateDto.newName;
    }

    if (updateDto.newPhone) {
      user.phone = updateDto.newPhone;
    }
```

With the old check, `!== undefined`, a `null` would reach the `name` column, which does not allow it.

### V3 🟡 remove unknown fields

In `src/main.ts`, **after** V1:

```ts
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
```

`whitelist` removes every field that has no decorator. Without V1, it would empty the whole `CreateRoomDto`.

---

## 4. Price and configuration

### R2 🟠 the price must be a number

New file:

`src/utils/decimal.transformer.ts`

```ts
import { ValueTransformer } from 'typeorm';

// Postgres returns DECIMAL columns as strings: convert them back to numbers.
export const decimalTransformer: ValueTransformer = {
  to: (value: number): number => value,
  from: (value: string): number => Number(value),
};
```

In `src/modules/rooms/rooms.entity.ts`:

```ts
import { decimalTransformer } from '../../utils/decimal.transformer.js';

  @Column({
    type: 'decimal',
    precision: 7,
    scale: 2,
    transformer: decimalTransformer,
  })
  pricePerNight: number;
```

**Why:** Postgres sends `decimal` values as text. The transformer turns them back into numbers when a room is read.

### G1 🟠 the database password

```bash
npm install @nestjs/config
```

Fill in your `.env`. It is empty now, and Git already ignores it:

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=<your password>
DB_NAME=ait_lux_hotel
DB_SYNCHRONIZE=true
```

Also commit a `.env.example` with the same names and an empty password, so your teammate knows what to fill in.

`src/utils/db.ts`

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

`src/app.module.ts`

```ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { DBModule } from './utils/db.js';

//modules
import UsersModule from './modules/users/users.module.js';
import RoomsModule from './modules/rooms/rooms.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DBModule,
    UsersModule,
    RoomsModule,
  ],
})
export class AppModule {}
```

> The old password stays in the Git history. If you use it anywhere else, or the repository is public, change it.

---

## 5. Optional (🟡)

### G5 unit tests

With this file, `npm test` works again. It needs no database.

`src/modules/users/users.service.spec.ts`

```ts
import { ConflictException, NotFoundException } from '@nestjs/common';

import UsersService from './users.service.js';
import UsersRepository from './users.repository.js';
import User from './users.entity.js';
import { UsersMapper } from './dto/index.js';
import RoomsService from '../rooms/rooms.service.js';
import Room from '../rooms/rooms.entity.js';
import { RoomsMapper } from '../rooms/dto/index.js';

const makeRoom = (id: number): Room =>
  Object.assign(new Room(), { id, number: 100 + id, isBooked: true });

const makeUser = (room: Room | null = null): User =>
  Object.assign(new User(), { id: 1, name: 'Anna', active: true, room });

describe('UsersService', () => {
  const repository = {
    createUser: vi.fn(async (user: User) => user),
    findUserById: vi.fn(),
    findUserByRoomId: vi.fn(),
  };
  const roomsService = { bookRoom: vi.fn(), releaseRoom: vi.fn() };
  const service = new UsersService(
    repository as unknown as UsersRepository,
    new UsersMapper(new RoomsMapper()),
    roomsService as unknown as RoomsService,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    repository.findUserByRoomId.mockResolvedValue(null);
  });

  it('books a free room', async () => {
    repository.findUserById.mockResolvedValue(makeUser());
    roomsService.bookRoom.mockResolvedValue(makeRoom(10));

    const result = await service.bookRoom(1, 10);

    expect(result.room?.id).toBe(10);
  });

  it('does not let a user book a second room', async () => {
    repository.findUserById.mockResolvedValue(makeUser(makeRoom(5)));

    await expect(service.bookRoom(1, 10)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(roomsService.bookRoom).not.toHaveBeenCalled();
  });

  it('frees the room when its user is deleted', async () => {
    repository.findUserById.mockResolvedValue(makeUser(makeRoom(10)));

    await service.deleteUserById(1);

    expect(repository.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ active: false, room: null }),
    );
    expect(roomsService.releaseRoom).toHaveBeenCalledWith(10);
  });

  it('returns 404 when the user to delete does not exist', async () => {
    repository.findUserById.mockResolvedValue(null);

    await expect(service.deleteUserById(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
```

These tests call the service directly, so they would not have found the controller bugs. For those, try every route once in Swagger (`http://localhost:3000/swagger`).

### U23 password hashing

```bash
npm install bcryptjs
```

In `users.service.ts` `createUser`:

```ts
import { hash } from 'bcryptjs';

    const entity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);
    entity.password = await hash(usersCreateDto.password, 10);
    await this.repository.createUser(entity);

    return this.mapper.mapEntityToUsersResponseDto(entity);
```

Users created before this keep their plain-text password, so create the test users again.

### S1 show the fields in Swagger

In `nest-cli.json`:

```json
  "compilerOptions": {
    "deleteOutDir": true,
    "plugins": ["@nestjs/swagger"]
  }
```

The plugin reads your `*.dto.ts` files, so you do not need `@ApiProperty()` on every field. Restart `npm run start:dev` afterwards.

### Smaller items

| # | What to do |
|---|------------|
| U15 | Rename `createUser` / `createRoom` in the **repositories** to `save`, and update the calls in the services. Keep the service methods `createUser` and `createRoom`. |
| R10 | Delete `findFreeRooms()` if you filter in the frontend. Keep `findRoomByNumber()`; `createRoom` needs it. |
| R8 | Add an `UpdateRoomDto` and an `updateRoom` method if the price should be editable. |
| U14, R4 | Fix the typos in the messages and remove the note comments. |

---

## 6. Checklist

| # | Sev | Fix | Done |
|---|-----|-----|------|
| C1, C2 | 🔴 | `ParseIntPipe` for every id | ☐ |
| C3 | 🔴 | one address per action | ☐ |
| C4 | 🔴 | same name in the route and in `@Param()` | ☐ |
| C5 | 🔴 | `:roomType` without a dash | ☐ |
| C6, C7 | 🔴 | remove book and release from the rooms controller | ☐ |
| U18, U21 | 🔴 | `deleteUserById`: 404, and free the room | ☐ |
| V1 | 🟠 | decorators in `CreateRoomDto` | ☐ |
| V2 | 🟠 | `@IsOptional()` in `UpdateUsersDto` | ☐ |
| R2 | 🟠 | `decimalTransformer` | ☐ |
| G1 | 🟠 | `@nestjs/config` and `.env` | ☐ |
| C8, V3, G5, U23, S1, U15, R10, R8, U14, R4 | 🟡 | optional | ☐ |

After the fixes, these requests should give these answers:

| Request | Expected |
|---------|----------|
| `GET /users/1` | 200 |
| `PUT /users/1` with `{"newName": "Maria"}` | 200 |
| `PUT /users/1/book/1` | 200, `room.isBooked` is `true` |
| `PUT /users/1/book/2` | 409, the user already has a room |
| `PUT /users/2/book/1` | 409, the room is booked |
| `PUT /users/1/cancel-booking` | 200, `room` is `null` |
| `PUT /rooms/1/type/PREMIUM` | 204 |
| `POST /rooms` with `{}` | 400 |
| `DELETE /users/1`, then `PUT /users/1/restore` | 204, then 200 |
| `DELETE /users/999` | 404 |
