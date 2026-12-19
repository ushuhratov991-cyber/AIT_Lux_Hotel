# AIT Lux Hotel: the simple version

Updated on 2026-12-19 for commit `6f32914`. This document replaces the earlier one. **No source code was changed**: you make the changes yourself.

The goal of this project is to learn modules and NestJS. So everything here uses only what your course project (`cohort_83_nestjs_project`) and your own first version already use: `save`, `find`, `findOne`, `delete`, `if` and `throw`.

**How it was checked.** The code below was put into a separate copy of your project. Type-check, lint and build pass, and about 50 requests were sent to it with a temporary in-memory Postgres. Your own database was not used.

---

## 1. What to remove

| # | Remove | Where it is now | Write instead |
|---|--------|-----------------|---------------|
| 1 | The config library: `ConfigModule`, `ConfigService`, `forRootAsync`, `inject`, `useFactory`, `getOrThrow<string>()` | `app.module.ts`, `db.ts`, `package.json` | `forRoot({ ... })` with plain values, as in the course |
| 2 | `.env` and `.env.examples.md` | Project root | Nothing: only the config library used them |
| 3 | `where: FindOptionsWhere<User>`, `fields: Partial<User>` | `updateUser` in `users.repository.ts` | Change the object, then `save()` it |
| 4 | `where: FindOptionsWhere<Room>`, `fields: Partial<Room>` | `updateRoom` and `deleteRoom` in `rooms.repository.ts` | Change the object, then `save()` it; `delete(id)` |
| 5 | `(result.affected ?? 0) > 0` | Both repositories | Nothing: the service checks with `if` before saving |
| 6 | `IsNull()` | `bookRoom` in `users.service.ts` | `if (user.room)` |
| 7 | `updateDto.newName ?? user.name` | `updateUser` in `users.service.ts` | `if (updateDto.newName)` |
| 8 | `user?.room` | `deleteUserById` in `users.service.ts` | `if (room)` |
| 9 | `try { ... } catch (error) { ... throw error; }` | `bookRoom` in `users.service.ts` | Nothing |
| 10 | The private method `unlinkAndRelease` | `users.service.ts` | Two simple lines where they are needed |
| 11 | `ValueTransformer`: the file `decimal.transformer.ts` | `utils/`, `rooms.entity.ts` | `Number(...)` in the mapper |
| 12 | `import { NumericType } ...` | `entity.not-found.exception.ts` | Nothing: it is not used |

**The main idea.** Every change now has the same three steps:

```ts
    const room: Room = await this.getEntityById(id); // 1. find
    room.type = typeOfRooms;                         // 2. change
    await this.repository.createRoom(room);          // 3. save
```

`save()` creates a new row if the object has no `id`, and updates the row if it has one. That is why one repository method is enough for both. Your course project does the same in `setRole` and `deleteUserById`.

**Not removed:** `@OneToOne` and `@JoinColumn` (the assignment needs a link between user and room), `@IsOptional`, `ParseEnumPipe` and your four exception classes.

---

## 2. The config library (1, 2)

Do these steps in this order:

1. Replace `db.ts` and `app.module.ts` with the code below.
2. Copy your password from `.env` into `db.ts`.
3. Run `npm uninstall @nestjs/config`.
4. Delete `.env` and `.env.examples.md`.

`src/utils/db.ts`

```ts
import { TypeOrmModule } from '@nestjs/typeorm';

export const DBModule = TypeOrmModule.forRoot({
  type: 'postgres',
  host: 'localhost',
  port: 5432,
  username: 'postgres',
  password: 'your password',
  database: 'ait_lux_hotel',
  autoLoadEntities: true,
  synchronize: true,
});
```

`src/app.module.ts`

```ts
import { Module } from '@nestjs/common';

import { DBModule } from './utils/db.js';

//modules
import UsersModule from './modules/users/users.module.js';
import RoomsModule from './modules/rooms/rooms.module.js';

@Module({
  imports: [DBModule, UsersModule, RoomsModule],
})
export class AppModule {}
```

**What you should know:** `db.ts` goes to GitHub, so everyone who can open the repository can read this password. For a training database on your own computer that is usually acceptable, if you don't use the same password anywhere else. The current password is already in the Git history, so nothing new becomes visible.

---

## 3. Rooms module (4, 5, 11)

`src/modules/rooms/rooms.repository.ts`

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import Room from './rooms.entity.js';

@Injectable()
class RoomsRepository {
  constructor(
    @InjectRepository(Room)
    private readonly repo: Repository<Room>,
  ) {}

  // save() creates a new room, or updates the room if it already has an id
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

  async deleteRoomById(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}

export default RoomsRepository;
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
    const room: Room = await this.getEntityById(id);

    room.type = typeOfRooms;
    await this.repository.createRoom(room);
  }

  async bookRoom(id: number): Promise<Room> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new BookingConflictException(`room ${id} is already booked`);
    }

    room.isBooked = true;
    return this.repository.createRoom(room);
  }

  async releaseRoom(id: number): Promise<void> {
    const room: Room = await this.getEntityById(id);

    room.isBooked = false;
    await this.repository.createRoom(room);
  }

  async deleteRoom(id: number): Promise<void> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new BookingConflictException(
        `room ${id} is booked and cannot be deleted`,
      );
    }

    await this.repository.deleteRoomById(id);
  }
}

export default RoomsService;
```

### The price

In `rooms.entity.ts`, delete the import of `decimalTransformer` and write the column in one line:

```ts
  @Column({ type: 'decimal', precision: 7, scale: 2 })
  pricePerNight: number;
```

In `rooms-mapper.ts`, change one line in `mapRoomEntityToDto`:

```ts
    // Postgres returns a decimal as a string, so we turn it into a number
    roomResponseDto.pricePerNight = Number(entity.pricePerNight);
```

Then delete `src/utils/decimal.transformer.ts`.

---

## 4. Users module (3, 5–10)

`src/modules/users/users.repository.ts`

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import User from './users.entity.js';

@Injectable()
class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
  ) {}

  // save() creates a new user, or updates the user if it already has an id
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

    b
  }
}

export default UsersRepository;
```

Two methods are gone besides `updateUser`:

- `deleteUserById`: nothing calls it, because a user is only made inactive.
- `findUserByRoomId`: `RoomsService.bookRoom` already checks `room.isBooked`, so a second check is not needed.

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

    if (updateDto.newName) {
      user.name = updateDto.newName;
    }

    if (updateDto.newPhone) {
      user.phone = updateDto.newPhone;
    }

    await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async deleteUserById(id: number): Promise<void> {
    const user: User = await this.getActiveEntityById(id);
    const room: Room | null = user.room;

    user.active = false;
    user.room = null;
    await this.repository.createUser(user);

    // The room becomes free when its user is deleted
    if (room) {
      await this.roomsService.releaseRoom(room.id);
    }
  }

  async restoreUserById(id: number): Promise<UserResponseDto> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user) {
      throw new EntityNotFoundException('User', id);
    }

    if (user.active) {
      throw new EntityUpdateException(`User with id ${id} is already active`);
    }

    user.active = true;
    await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async bookRoom(userId: number, roomId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    // One user can book only one room
    if (user.room) {
      throw new BookingConflictException(`user ${userId} already has a room`);
    }

    // roomsService.bookRoom throws an error if the room is already booked
    user.room = await this.roomsService.bookRoom(roomId);
    await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);
    const room: Room | null = user.room;

    if (!room) {
      throw new BookingConflictException(`user ${userId} has no booked room`);
    }

    user.room = null;
    await this.repository.createUser(user);
    await this.roomsService.releaseRoom(room.id);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }
}

export default UsersService;
```

**How the two modules work together.** `UsersService` never changes a room itself. It asks `RoomsService` to do it (`bookRoom`, `releaseRoom`). This works because `RoomsModule` has `RoomsService` in its `exports`, and `UsersModule` has `RoomsModule` in its `imports`.

---

## 5. Bugs that are still in your code

### Two wrong pipes in `users.controller.ts`

`GET /users/:id` and `PUT /users/:id` always return 400.

| Method | Now | Write |
|--------|-----|-------|
| `getUserByIdRequest` | `@Param('id', ParseArrayPipe)` | `@Param('id', ParseIntPipe)` |
| `updateUserRequest` | `@Param('id', ParseBoolPipe)` | `@Param('id', ParseIntPipe)` |

`ParseArrayPipe` expects a list, and `ParseBoolPipe` expects `true` or `false`. An id is a number. Then delete both names from the import.

### The price accepts `-5`

In `create-room.dto.ts`, import `Max` from `class-validator` and write:

```ts
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999.99)
  pricePerNight: number;
```

The column is `decimal(7, 2)`: two decimal places, and at most 99999.99. `@Max` is the opposite of `@Min`, which your course project uses.

### The phone in `create-user.dto.ts`

`@IsPhoneNumber()` is simpler than the regular expression, and you already import it and use it in `update-user.dto.ts`:

```ts
  @IsPhoneNumber()
  phone: string;
```

---

## 6. Removed from the earlier version of this document

Don't add these. Nothing in your code uses them.

| Removed | What it was for |
|---------|-----------------|
| `isUniqueViolation` with `QueryFailedError` | Two identical `POST` requests at the same moment |
| `ParseIdPipe` with `PipeTransform` | Ids above 2147483647 |
| `@Transform(...)` on the email | Capital letters in the email |
| Regular expressions with `\p{L}`, `\P{Cc}`, `(?:...)` | Unusual names, passwords and phones |
| `bcryptjs` | Hashing passwords |
| Unit tests with `vi.fn()` and `as unknown as` | Testing the service without a database |
| The Swagger plugin in `nest-cli.json` | Fields in Swagger |

[EXCEPTIONS_AND_VALIDATION.md](EXCEPTIONS_AND_VALIDATION.md) still contains some of this advanced code. Don't copy from it.

---

## 7. What the simple version does not do

The booking rules work when requests come one after another. These cases stay open, and the assignment doesn't mention them:

| Case | What happens |
|------|--------------|
| Two users book the same room at the same moment | Only one gets it. The other gets 500 instead of 409 |
| One user books two rooms at the same moment | Both answers are 200. The user has one room, and the other stays marked as booked with no guest |
| The same room number or email is sent twice at the same moment | One is saved, the other gets 500 |
| An id or room number above 2147483647 | 500 |
| `a1@mail.com` and `A1@MAIL.COM` | Two different users |
| The name `---`, or a phone with text around it | Accepted |

The removed code was there for these cases. You can come back to them when you learn transactions.

---

## 8. Checklist

Replace each repository **together with** its service, because the method names change.

| Step | What | Done |
|------|------|------|
| 1 | `db.ts`, `app.module.ts`, then remove the library and both `.env` files | ☐ |
| 2 | `rooms.repository.ts` and `rooms.service.ts` | ☐ |
| 3 | The price: `rooms.entity.ts`, `rooms-mapper.ts`, delete `decimal.transformer.ts` | ☐ |
| 4 | `users.repository.ts` and `users.service.ts` | ☐ |
| 5 | The two pipes in `users.controller.ts` | ☐ |
| 6 | The price and phone checks in the DTOs | ☐ |
| 7 | Delete the `NumericType` import | ☐ |
| 8 | `npm run build` and `npm run lint` | ☐ |

Then try these requests in Swagger (`/swagger`), in this order. You need users 1 and 2 and rooms 1 and 2.

| Request | Expected |
|---------|----------|
| `GET /users/1` | 200 |
| `PUT /users/1/book/1` | 200 |
| `PUT /users/1/book/2` | 409: the user already has a room |
| `PUT /users/2/book/1` | 409: the room is already booked |
| `PUT /users/1` with `{"newName": "Maria"}` | 200, and the user still has the room |
| `DELETE /rooms/1` | 409: the room is booked |
| `PUT /users/1/cancel-booking` | 200, and the room is free again |
| `PUT /users/2/book/1` | 200 |
| `DELETE /users/2` | 200, and the room is free again |
| `PUT /users/2/restore` | 200, without a room |
| `POST /rooms` with the price `-5` | 400 |
