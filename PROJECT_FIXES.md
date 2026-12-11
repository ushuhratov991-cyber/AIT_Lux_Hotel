# AIT Lux Hotel: how to fix the issues in PROJECT_REVIEW.md

This document **only demonstrates** the fixes. **No source code in the project was changed.** You apply the fixes yourselves.

For every issue in [PROJECT_REVIEW.md](PROJECT_REVIEW.md) you get:

- **Status** in your current code:
  - ✅ already fixed
  - ⚠️ partly fixed
  - ❌ still to do
  - ⏭️ not applied (see the reason given)
- **Now**: the code as it is in your files today.
- **Fix**: what to write instead.
- **Why**: one or two sentences.

Ground rules:

- **The entity fields stay exactly as the task defines them.**
  - User: `id, name, email, password, phone, room, active`
  - Room: `id, number, numberOfRooms, type, pricePerNight, isBooked`
  - No field is added or removed. Only column *options* such as `unique` or `nullable` change.
- 🟡 items are optional. They are shown so you can decide.
- The fixes were tried together in a **separate copy** of the project, not in your project. There, TypeScript, lint and the build passed, and a full test suite for both services passed (20 of 20). Step G5 shows a shorter example from it.

Suggested order: section 1 (users) → section 2 (rooms) → section 3 (module files) → section 4 (general). The booking logic (U17) needs R12 and section 3, so finish those before testing booking.

---

## 1. Users module

### U1 🔴 `@Entity()`: ✅ already fixed

`src/modules/users/users.entity.ts` now has `@Entity()`. Nothing to do.

### U2 🔴 `@JoinColumn()` on the relation: ✅ already fixed

```ts
@OneToOne((): typeof Room => Room, { nullable: true })
@JoinColumn()
room: Room;
```

`@JoinColumn()` creates the `roomId` column in the `user` table. On a `@OneToOne`, TypeORM makes that column **UNIQUE**, so the database itself stops two users from holding the same room. The type on the last line is fixed in U3.

### U3 🟠 `room` can be `null`: ❌ to do

File: `src/modules/users/users.entity.ts`

**Now**

```ts
  room: Room;
```

**Fix**

```ts
  room: Room | null;
```

**Why:** a user without a booking has no room, and the database column is already nullable (`{ nullable: true }`). With `Room | null`, TypeScript forces you to check before using `user.room`, which prevents the crash in U12.

### U4 🔴 `active` default: ✅ already fixed

`@Column({ default: true })` is there.

### U5 🔴 and U7 🔴 `name` in `CreateUserDto` and the mapper: ✅ already fixed

### U6 🟡 file name `users.entitity.ts`: ✅ already fixed

The file is now `users.entity.ts`.

### U8 🟠 `name` and `active` in `UserResponseDto`: ⚠️ partly

The DTO has the fields now, but the mapper never fills them, so they are always `undefined`. The fix is in **U12**.

Also add the missing `;` in `src/modules/users/dto/responses/users-response.dto.ts`:

```ts
  name: string;
```

### U9 🟠 partial update: ⚠️ partly

The DTO is fixed (`newName?`, `newPhone?`). But the **service** does nothing with the values.

File: `src/modules/users/users.service.ts`

**Now**

```ts
  async updateUser(id: number, updateDto: UpdateUsersDto): Promise<void> {
    const foundUser: User | null = await this.repository.findUserById(id);

    if (foundUser) {
      updateDto.newName;
      updateDto.newPhone;
      await this.repository.createUser(foundUser);
    }
  }
```

`updateDto.newName;` on its own line only *reads* the value; it does not assign it. The user is saved unchanged, so every update is lost.

**Fix** (this also covers U21: 404 instead of silently doing nothing)

```ts
  async updateUser(
    id: number,
    updateDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(id);

    if (updateDto.newName !== undefined) {
      user.name = updateDto.newName;
    }
    if (updateDto.newPhone !== undefined) {
      user.phone = updateDto.newPhone;
    }

    const saved: User = await this.repository.save(user);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }
```

`this.repository.save` is the renamed `createUser`; see U15.

### U10 🟡 deep import: ✅ already fixed

### U11 🟡 mapper file name: ✅ already fixed

The mappers are now `dto/users-mapper.ts` and `dto/rooms-mapper.ts`.

### U12 🔴 mapper crashes for a user without a room: ❌ to do

File: `src/modules/users/dto/users-mapper.ts`

**Now**

```ts
  mapEntityToUsersResponseDto(entity: User): UserResponseDto {
    const userResponseDto: UserResponseDto = new UserResponseDto();

    userResponseDto.id = entity.id;
    userResponseDto.email = entity.email;
    userResponseDto.phone = entity.phone;
    userResponseDto.room = this.roomsMapper.mapRoomEntityToDto(entity.room);

    return userResponseDto;
  }
```

**Fix** (this also fills `name` and `active`, from U8)

```ts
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
```

In `mapUserCreateDtoToEntity`, also add `entity.room = null;` next to `entity.active = true;`. That keeps the new user consistent with the `Room | null` type from U3.

**Why:** a new user has no room. `mapRoomEntityToDto(undefined)` throws `Cannot read properties of undefined (reading 'id')`, so **every** `createUser` call failed.

### U13 🟠 create mapper sets `name` and `active`: ✅ already fixed

### U14 🟡 typo `entitity`: ⚠️ partly

It is fixed in the mapper, but still in `users.service.ts` `createUser`. It disappears with the U22 fix.

### U15 🟡 repository `createUser()` is used for updates: ❌ optional

File: `src/modules/users/users.repository.ts`

**Now**

```ts
  async createUser(user: User): Promise<User> {
    return this.repo.save(user);
  }
```

**Fix**

```ts
  // Used for both create and update
  async save(user: User): Promise<User> {
    return this.repo.save(user);
  }
```

Then, in `users.service.ts`, replace every `this.repository.createUser(` with `this.repository.save(`. Do the same in rooms: rename `createRoom` in `rooms.repository.ts` to `save`, and update its calls in `rooms.service.ts`.

**Why:** the method is called from `updateUser`, `deleteUserById` and `restoreUserById`, where nothing is created. `save` says what it does.

### U16 🟠 lookups by email and by room: ⚠️ partly

Both methods exist now. But `findUserByRoomId` returns an **array**, although one room can belong to only one user.

File: `src/modules/users/users.repository.ts`

**Now**

```ts
  async findUserByRoomId(roomId: number): Promise<User[]> {
    return this.repo.find({
      where: { room: { id: roomId } },
      relations: { room: true },
    });
  }
```

**Fix**

```ts
  // One-to-one: at most one user can hold a room
  async findUserByRoomId(roomId: number): Promise<User | null> {
    return this.repo.findOne({
      where: { room: { id: roomId } },
      relations: { room: true },
    });
  }
```

`findUserByEmail` is correct. It gets used in U22, and `findUserByRoomId` in U17.

### U17 🔴 booking logic: ❌ to do

This is the main requirement of the task. The current code is only a stub, with entity types where ids are expected:

**Now** (`src/modules/users/users.service.ts`)

```ts
  async bookRoom(userId: User, roomId: Room) {}

  async cancelBooking(userId: User) {}
```

You need three things.

**Step 1: inject `RoomsService` into `UsersService`.** This only works after section 3, when `RoomsModule` exports `RoomsService`.

```ts
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import RoomsService from '../rooms/rooms.service.js';
// keep: import Room from '../rooms/rooms.entity.js';

  constructor(
    private readonly repository: UsersRepository,
    private readonly mapper: UsersMapper,
    private readonly roomsService: RoomsService,
  ) {}
```

**Step 2: the RoomsService methods `bookRoom` and `releaseRoom`.** These are in R12 below.

**Step 3: replace the two stubs.**

```ts
  async bookRoom(userId: number, roomId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    // Rule: one user can book only one room
    if (user.room) {
      throw new ConflictException(
        `User with id ${userId} already has a booked room`,
      );
    }

    // Rule: one room can be booked by only one user
    const owner: User | null = await this.repository.findUserByRoomId(roomId);

    if (owner) {
      throw new ConflictException(`Room with id ${roomId} is already booked`);
    }

    // Throws 404 if the room does not exist, 409 if it is already booked
    const room: Room = await this.roomsService.bookRoom(roomId);

    user.room = room;

    try {
      await this.repository.save(user);
    } catch (error) {
      // Undo the booking flag if linking the user failed
      // (e.g. the UNIQUE constraint on "roomId" was hit by a parallel request)
      await this.roomsService.releaseRoom(roomId);
      throw error;
    }

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    if (!user.room) {
      throw new ConflictException(`User with id ${userId} has no booked room`);
    }

    await this.unlinkRoomAndSave(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  // Unlinks the user's room (if any), saves the user, then marks the room as free
  private async unlinkRoomAndSave(user: User): Promise<void> {
    const room: Room | null = user.room;

    user.room = null;
    await this.repository.save(user);

    if (room) {
      await this.roomsService.releaseRoom(room.id);
    }
  }
```

How the four rules from the task are covered:

| Rule from the task | Where it is enforced |
|--------------------|----------------------|
| One user can book only one room | `if (user.room) throw ConflictException`. The user row also has a single `roomId` column. |
| One room can be booked by only one user | the `findUserByRoomId` check, plus the UNIQUE `roomId` column (U2) |
| `room` in User refers to Room | `@OneToOne` with `@JoinColumn()` in `users.entity.ts` |
| A booked room cannot be booked by another user | `RoomsService.bookRoom`: the `isBooked` check, then the atomic UPDATE in `markAsBooked` (R12) |

**Why this order in `unlinkRoomAndSave`:** the user is unlinked **first** and the room freed **second**. If the app crashed in between, you get a room flagged as booked with no guest, which is safe. The other order could let a second user book a room that is still linked to the first user.

### U18 🔴 `deleteUserById`: ⚠️ partly

The wrong `this.createUser(...)` call is fixed. But the user's **room is not freed**, so it stays booked forever.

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

**Fix** (this uses the helper `unlinkRoomAndSave` from U17, and covers U21)

```ts
  // Soft delete: deactivates the user and frees their room
  async deleteUserById(id: number): Promise<void> {
    const user: User = await this.getActiveEntityById(id);

    user.active = false;
    await this.unlinkRoomAndSave(user);
  }
```

### U19 🟠 `active` check in `getActiveEntityById`: ✅ already fixed

### U20 🟠 `NotFoundException` in users: ✅ already fixed

The rooms side is R13.

### U21 🟠 silent "do nothing" when the user is not found: ❌ to do

`updateUser` and `deleteUserById` are covered by U9 and U18. Remaining: `restoreUserById`.

**Now**

```ts
  async restoreUserById(id: number): Promise<void> {
    const userRestore: User | null = await this.repository.findUserById(id);

    if (userRestore && !userRestore.active) {
      userRestore.active = true;
      await this.repository.createUser(userRestore);
    }
  }
```

**Fix**

```ts
  async restoreUserById(id: number): Promise<UserResponseDto> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    if (user.active) {
      throw new ConflictException(`User with id ${id} is already active`);
    }

    user.active = true;
    const saved: User = await this.repository.save(user);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }
```

`findUserById` is used here, not `getActiveEntityById`, because the user is **inactive** on purpose.

### U22 🟠 duplicate email: ❌ to do

**Now**

```ts
  async createUser(usersCreateDto: CreateUserDto): Promise<UserResponseDto> {
    const entitity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);
    await this.repository.createUser(entitity);
    return this.mapper.mapEntityToUsersResponseDto(entitity);
  }
```

**Fix**

```ts
  async createUser(usersCreateDto: CreateUserDto): Promise<UserResponseDto> {
    const existing: User | null = await this.repository.findUserByEmail(
      usersCreateDto.email,
    );

    if (existing) {
      throw new ConflictException(
        `User with email ${usersCreateDto.email} already exists`,
      );
    }

    const entity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);
    const saved: User = await this.repository.save(entity);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }
```

**Why:** without the check, the database's unique-email error reaches the client as a 500. With it, the client gets a clear 409. Returning `saved` guarantees the response has the generated `id`.

### U23 🟡 password hashing: ❌ optional

```bash
npm install bcryptjs
```

In `users.service.ts`:

```ts
import { hash } from 'bcryptjs';

const PASSWORD_SALT_ROUNDS = 10;

// in createUser, after mapping and before saving:
    entity.password = await hash(usersCreateDto.password, PASSWORD_SALT_ROUNDS);
```

For a later login, check passwords with `compare(plainPassword, user.password)` from `bcryptjs`. `bcryptjs` is pure JavaScript, so there is no native build on Windows, and it includes its own types.

### U24 🟡 typo `userResotore`: ✅ already fixed

---

## 2. Rooms module

### R1 🟠 room `number` must be unique: ❌ to do

File: `src/modules/rooms/rooms.entity.ts`

**Now**

```ts
  @Column()
  number: number; //nomer
```

**Fix**

```ts
  @Column({ unique: true }) // room number on the door, e.g. 101
  number: number;
```

This changes only the column option; the field stays the same.

### R2 🟠 `pricePerNight` is an integer column: ❌ to do

**Now**

```ts
  @Column()
  pricePerNight: number;
```

`@Column()` on a `number` becomes `integer` in Postgres, so 99.90 cannot be stored.

**Fix:** first create a new helper file `src/utils/decimal.transformer.ts`:

```ts
import { ValueTransformer } from 'typeorm';

// Postgres returns DECIMAL/NUMERIC columns as strings: convert them back to numbers.
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null): number | null | undefined => value,
  from: (value?: string | null): number | null | undefined =>
    value === null || value === undefined ? value : Number(value),
};
```

Then use it in the entity:

```ts
import { decimalTransformer } from '../../utils/decimal.transformer.js';

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  pricePerNight: number;
```

**Why the transformer:** the `pg` driver returns `decimal` values as strings (`"99.90"`). Without the transformer, `pricePerNight` would be a string at runtime even though it is typed as `number`.

The simpler alternative is `@Column({ type: 'float' })`, which needs no transformer, but floats can round (`0.1 + 0.2`). For money, `decimal` is the safer choice.

### R3 🟡 inverse side `Room.user`: ⏭️ not applied

The task defines the Room fields (`id, number, numberOfRooms, type, pricePerNight, isBooked`), so **no `user` field is added**. The relation works from the User side alone, and "who booked room X" is answered by `UsersRepository.findUserByRoomId` (U16).

### R4 🟡 comments: ❌ optional

Replace `//nomer` and `// kolichestvo komnat` with English, as in R1, or remove them. Here is the whole entity after R1, R2 and R4. It still has exactly the six fields from the task:

<details>
<summary><b>Full corrected file</b>: <code>src/modules/rooms/rooms.entity.ts</code></summary>

```ts
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

import { RoomsType } from './enum/room.enum.js';
import { decimalTransformer } from '../../utils/decimal.transformer.js';

@Entity()
class Room {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true }) // room number on the door, e.g. 101
  number: number;

  @Column() // how many rooms the suite has
  numberOfRooms: number;

  @Column({ type: 'enum', enum: RoomsType })
  type: RoomsType;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  pricePerNight: number;

  @Column({ default: false })
  isBooked: boolean;
}

export default Room;
```

</details>

### R5 🟡 `STANDART` vs `STANDARD`: no code change

Keep `STANDARD`: it is the correct English spelling, and the task has a typo. Agree on this in the team, so nobody "fixes" it back.

### R6 🟠 new room created as booked: ❌ to do

File: `src/modules/rooms/dto/rooms-mapper.ts`

**Now**

```ts
    roomEntity.isBooked = true;
```

**Fix**

```ts
    roomEntity.isBooked = false;
```

**Why:** with `true`, every new room is already booked, and nobody can ever book it.

### R7 🟡 wrong method name in the rooms mapper: ❌ to do

File: `src/modules/rooms/dto/rooms-mapper.ts`

**Now**

```ts
  mapEntityListToUserResponseDtoList(entityList: Room[]): RoomResponseDto[] {
```

**Fix**

```ts
  mapEntityListToRoomResponseDtoList(entityList: Room[]): RoomResponseDto[] {
```

Also update the call in `rooms.service.ts` `getAllRooms`.

### R8 🟡 `UpdateRoomDto`: ❌ optional

New file `src/modules/rooms/dto/requests/update-room.dto.ts`:

```ts
import { RoomsType } from '../../enum/room.enum.js';

export class UpdateRoomDto {
  numberOfRooms?: number;
  type?: RoomsType;
  pricePerNight?: number;
}
```

`number` and `isBooked` are left out on purpose: the number is the room's identity, and `isBooked` changes only through booking.

Add it to `src/modules/rooms/dto/index.ts`:

```ts
export { UpdateRoomDto } from './requests/update-room.dto.js';
```

The service method that uses it, `updateRoom`, is in the full `rooms.service.ts` after R16. If you add validation (G4), the decorators go on these fields.

### R9 🟡 formatting of `rooms/dto/index.ts`: ✅ already fixed

### R10 🟡 room lookups: ❌ to do

R16 needs `findRoomByNumber`.

File: `src/modules/rooms/rooms.repository.ts`. Add:

```ts
  async findFreeRooms(): Promise<Room[]> {
    return this.repo.find({ where: { isBooked: false } });
  }

  async findRoomByNumber(number: number): Promise<Room | null> {
    return this.repo.findOneBy({ number });
  }
```

### R11 🔴 `export default RoomsService`: ✅ already fixed

### R12 🔴 booking methods in rooms: ❌ to do

**Repository.** Add to `rooms.repository.ts`:

```ts
  /**
   * Books the room only if it is still free, in a single UPDATE:
   * UPDATE room SET "isBooked" = true WHERE id = :id AND "isBooked" = false
   * Returns false if the room was already booked, even when two requests run at the same time.
   */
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
```

**Why one `UPDATE ... WHERE isBooked = false`:** if two users press "book" on the same room at the same moment, Postgres lets only one of them change the row (`affected = 1`). The other gets `affected = 0`. A plain "read, check, save" would let both through.

**Service.** Add to `rooms.service.ts` (you also need `ConflictException` in the `@nestjs/common` import):

```ts
  // Called by UsersService.bookRoom: marks the room as booked and returns it
  async bookRoom(id: number): Promise<Room> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new ConflictException(`Room with id ${id} is already booked`);
    }

    const booked: boolean = await this.repository.markAsBooked(id);

    if (!booked) {
      // Another request booked it between our read and our update
      throw new ConflictException(`Room with id ${id} is already booked`);
    }

    room.isBooked = true;
    return room;
  }

  // Called by UsersService when a booking is cancelled or a user is deleted
  async releaseRoom(id: number): Promise<void> {
    await this.repository.markAsFree(id);
  }
```

`RoomsService` knows nothing about users. The dependency goes only Users → Rooms, which avoids a circular dependency.

Full repository after R10, R12 and U15:

<details>
<summary><b>Full corrected file</b>: <code>src/modules/rooms/rooms.repository.ts</code></summary>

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

  // Used for both create and update
  async save(room: Room): Promise<Room> {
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

  /**
   * Books the room only if it is still free, in a single UPDATE:
   * UPDATE room SET "isBooked" = true WHERE id = :id AND "isBooked" = false
   * Returns false if the room was already booked, even when two requests run at the same time.
   */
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

  async deleteRoomById(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}

export default RoomsRepository;
```

</details>

### R13 🟠 `throw new Error()` in rooms: ❌ to do

File: `src/modules/rooms/rooms.service.ts`, method `getEntityById`.

**Now**

```ts
    if (!room) {
      throw new Error();
    }
```

**Fix**

```ts
    if (!room) {
      throw new NotFoundException(`Room with id ${id} not found`);
    }
```

Import `NotFoundException` from `@nestjs/common`. **Why:** a bare `Error` becomes a 500 with no message; `NotFoundException` becomes a 404 with a message.

### R14 🟠 `setRoomType` ignores a missing room: ❌ to do

**Now**

```ts
  async setRoomType(id: number, typeOfRooms: RoomsType): Promise<void> {
    const room: Room | null = await this.repository.findRoomById(id);

    if (room) {
      room.type = typeOfRooms;
      await this.repository.createRoom(room);
    }
  }
```

**Fix**

```ts
  async setRoomType(id: number, typeOfRooms: RoomsType): Promise<void> {
    const room: Room = await this.getEntityById(id);

    room.type = typeOfRooms;
    await this.repository.save(room);
  }
```

`getEntityById` already throws 404 (after R13), so the `if` is no longer needed.

### R15 🟠 `deleteRoom`: ❌ to do

Add to `rooms.service.ts`:

```ts
  async deleteRoom(id: number): Promise<void> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new ConflictException(
        `Room with id ${id} is booked and cannot be deleted`,
      );
    }

    await this.repository.deleteRoomById(id);
  }
```

**Why:** deleting a booked room would break the guest's booking, and the foreign key from `user.roomId` would block the delete anyway.

### R16 🟠 duplicate room number: ❌ to do

**Now**

```ts
  async createRoom(roomCreateDto: CreateRoomDto): Promise<RoomResponseDto> {
    const entity: Room = this.mapper.mapDtoToEntity(roomCreateDto);

    await this.repository.createRoom(entity);
    return this.mapper.mapRoomEntityToDto(entity);
  }
```

**Fix**

```ts
  async createRoom(roomCreateDto: CreateRoomDto): Promise<RoomResponseDto> {
    const existing: Room | null = await this.repository.findRoomByNumber(
      roomCreateDto.number,
    );

    if (existing) {
      throw new ConflictException(
        `Room with number ${roomCreateDto.number} already exists`,
      );
    }

    const entity: Room = this.mapper.mapDtoToEntity(roomCreateDto);
    const saved: Room = await this.repository.save(entity);

    return this.mapper.mapRoomEntityToDto(saved);
  }
```

Full `rooms.service.ts` after R7, R8 and R12–R16, U15, and the optional `getFreeRooms` (R10):

<details>
<summary><b>Full corrected file</b>: <code>src/modules/rooms/rooms.service.ts</code></summary>

```ts
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import RoomsRepository from './rooms.repository.js';
import Room from './rooms.entity.js';
import { RoomsType } from './enum/room.enum.js';

import {
  CreateRoomDto,
  RoomResponseDto,
  RoomsMapper,
  UpdateRoomDto,
} from './dto/index.js';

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
        `Room with number ${roomCreateDto.number} already exists`,
      );
    }

    const entity: Room = this.mapper.mapDtoToEntity(roomCreateDto);
    const saved: Room = await this.repository.save(entity);

    return this.mapper.mapRoomEntityToDto(saved);
  }

  async getAllRooms(): Promise<RoomResponseDto[]> {
    const rooms: Room[] = await this.repository.findAllRooms();

    return this.mapper.mapEntityListToRoomResponseDtoList(rooms);
  }

  async getFreeRooms(): Promise<RoomResponseDto[]> {
    const rooms: Room[] = await this.repository.findFreeRooms();

    return this.mapper.mapEntityListToRoomResponseDtoList(rooms);
  }

  async getEntityById(id: number): Promise<Room> {
    const room: Room | null = await this.repository.findRoomById(id);

    if (!room) {
      throw new NotFoundException(`Room with id ${id} not found`);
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
    await this.repository.save(room);
  }

  // Optional (R8): change type, price and/or number of rooms in one call
  async updateRoom(
    id: number,
    updateDto: UpdateRoomDto,
  ): Promise<RoomResponseDto> {
    const room: Room = await this.getEntityById(id);

    if (updateDto.numberOfRooms !== undefined) {
      room.numberOfRooms = updateDto.numberOfRooms;
    }
    if (updateDto.type !== undefined) {
      room.type = updateDto.type;
    }
    if (updateDto.pricePerNight !== undefined) {
      room.pricePerNight = updateDto.pricePerNight;
    }

    const saved: Room = await this.repository.save(room);

    return this.mapper.mapRoomEntityToDto(saved);
  }

  async deleteRoom(id: number): Promise<void> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new ConflictException(
        `Room with id ${id} is booked and cannot be deleted`,
      );
    }

    await this.repository.deleteRoomById(id);
  }

  // Called by UsersService.bookRoom: marks the room as booked and returns it
  async bookRoom(id: number): Promise<Room> {
    const room: Room = await this.getEntityById(id);

    if (room.isBooked) {
      throw new ConflictException(`Room with id ${id} is already booked`);
    }

    const booked: boolean = await this.repository.markAsBooked(id);

    if (!booked) {
      // Another request booked it between our read and our update
      throw new ConflictException(`Room with id ${id} is already booked`);
    }

    room.isBooked = true;
    return room;
  }

  // Called by UsersService when a booking is cancelled or a user is deleted
  async releaseRoom(id: number): Promise<void> {
    await this.repository.markAsFree(id);
  }
}

export default RoomsService;
```

</details>

---

## 3. Module files

Without these, none of the services or mappers can be injected, and Nest fails at startup as soon as anything needs them.

### `src/modules/rooms/rooms.module.ts`: ❌ to do

**Now**

```ts
@Module({
  imports: [TypeOrmModule.forFeature([Room])],
  providers: [RoomsRepository],
})
```

**Fix**

```ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import Room from './rooms.entity.js';
import RoomsRepository from './rooms.repository.js';
import RoomsService from './rooms.service.js';
import { RoomsMapper } from './dto/index.js';

@Module({
  imports: [TypeOrmModule.forFeature([Room])],
  // controllers: [RoomsController],
  providers: [RoomsRepository, RoomsService, RoomsMapper],
  exports: [RoomsService, RoomsMapper],
})
class RoomsModule {}

export default RoomsModule;
```

| Key | What | Why |
|-----|------|-----|
| `imports` | `TypeOrmModule.forFeature([Room])` | gives `Repository<Room>` to `@InjectRepository(Room)` |
| `providers` | `RoomsRepository`, `RoomsService`, `RoomsMapper` | every `@Injectable()` class of the module |
| `exports` | `RoomsService`, `RoomsMapper` | `UsersService` uses `RoomsService` (booking), and `UsersMapper` uses `RoomsMapper`. Without the export: `Nest can't resolve dependencies of the UsersMapper (?)`. |

### `src/modules/users/users.module.ts`: ❌ to do

**Now**

```ts
@Module({
  imports: [TypeOrmModule.forFeature([User])],
})
```

**Fix**

```ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import User from './users.entity.js';
import UsersRepository from './users.repository.js';
import UsersService from './users.service.js';
import { UsersMapper } from './dto/index.js';
import RoomsModule from '../rooms/rooms.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([User]), RoomsModule],
  // controllers: [UsersController],
  providers: [UsersRepository, UsersService, UsersMapper],
  exports: [UsersService],
})
class UsersModule {}

export default UsersModule;
```

| Key | What | Why |
|-----|------|-----|
| `imports` | `TypeOrmModule.forFeature([User])`, `RoomsModule` | `Repository<User>`, plus access to the exported `RoomsService` and `RoomsMapper` |
| `providers` | `UsersRepository`, `UsersService`, `UsersMapper` | every `@Injectable()` class of the module |
| `exports` | `UsersService` | optional now; useful for later modules (auth, for example) |

`RoomsModule` must **not** import `UsersModule`, or you get a circular dependency.

### `src/app.module.ts`: ✅ correct as it is

It only changes if you do G1.

### Full `users.service.ts` after U9, U14, U15, U17, U18, U21, U22, U23

If you skip U23, delete the `bcryptjs` import, the `PASSWORD_SALT_ROUNDS` constant and the `entity.password = await hash(...)` line.

<details>
<summary><b>Full corrected file</b>: <code>src/modules/users/users.service.ts</code></summary>

```ts
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';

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

const PASSWORD_SALT_ROUNDS = 10;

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

    const entity: User = this.mapper.mapUserCreateDtoToEntity(usersCreateDto);
    entity.password = await hash(usersCreateDto.password, PASSWORD_SALT_ROUNDS);

    const saved: User = await this.repository.save(entity);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }

  async getAllActiveUsers(): Promise<UserResponseDto[]> {
    const users: User[] = await this.repository.findAllActiveUsers();

    return this.mapper.mapEntityListToUsersResponseDtoList(users);
  }

  async getActiveEntityById(id: number): Promise<User> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user || !user.active) {
      throw new NotFoundException(`Active user with id ${id} not found`);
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

    if (updateDto.newName !== undefined) {
      user.name = updateDto.newName;
    }
    if (updateDto.newPhone !== undefined) {
      user.phone = updateDto.newPhone;
    }

    const saved: User = await this.repository.save(user);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }

  // Soft delete: deactivates the user and frees their room
  async deleteUserById(id: number): Promise<void> {
    const user: User = await this.getActiveEntityById(id);

    user.active = false;
    await this.unlinkRoomAndSave(user);
  }

  async restoreUserById(id: number): Promise<UserResponseDto> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    if (user.active) {
      throw new ConflictException(`User with id ${id} is already active`);
    }

    user.active = true;
    const saved: User = await this.repository.save(user);

    return this.mapper.mapEntityToUsersResponseDto(saved);
  }

  async bookRoom(userId: number, roomId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    // Rule 1: one user can book only one room
    if (user.room) {
      throw new ConflictException(
        `User with id ${userId} already has a booked room`,
      );
    }

    // Rule 2: one room can be booked by only one user
    const owner: User | null = await this.repository.findUserByRoomId(roomId);

    if (owner) {
      throw new ConflictException(`Room with id ${roomId} is already booked`);
    }

    // Throws 404 if the room does not exist, 409 if it is already booked
    const room: Room = await this.roomsService.bookRoom(roomId);

    user.room = room;

    try {
      await this.repository.save(user);
    } catch (error) {
      // Undo the booking flag if linking the user failed
      // (e.g. the UNIQUE constraint on "roomId" was hit by a parallel request)
      await this.roomsService.releaseRoom(roomId);
      throw error;
    }

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    if (!user.room) {
      throw new ConflictException(`User with id ${userId} has no booked room`);
    }

    await this.unlinkRoomAndSave(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  // Unlinks the user's room (if any), saves the user, then marks the room as free
  private async unlinkRoomAndSave(user: User): Promise<void> {
    const room: Room | null = user.room;

    user.room = null;
    await this.repository.save(user);

    if (room) {
      await this.roomsService.releaseRoom(room.id);
    }
  }
}

export default UsersService;
```

</details>

---

## 4. General and project-level

### G1 🟠 hard-coded DB password: ❌ to do

```bash
npm install @nestjs/config
```

Create `.env` in the project root. It is already in `.gitignore`, so it is never committed:

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=<your local password>
DB_NAME=ait_lux_hotel
DB_SYNCHRONIZE=true
```

Commit a `.env.example` with the same keys and an empty password, so teammates know what to fill in.

`src/utils/db.ts`. **Now:** `TypeOrmModule.forRoot({ ...hard-coded values... })`. **Fix:**

```ts
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

export const DBModule = TypeOrmModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    type: 'postgres',
    host: config.get<string>('DB_HOST', 'localhost'),
    port: Number(config.get<string>('DB_PORT', '5432')),
    username: config.getOrThrow<string>('DB_USERNAME'),
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.getOrThrow<string>('DB_NAME'),
    autoLoadEntities: true,
    // Development only: never set DB_SYNCHRONIZE=true in production.
    synchronize: config.get<string>('DB_SYNCHRONIZE') === 'true',
  }),
});
```

In `src/app.module.ts`, add `ConfigModule` **before** `DBModule`:

```ts
import { ConfigModule } from '@nestjs/config';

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

> The old password is already in the Git history on GitHub. If the repository is public, change the Postgres password.

### G2 🟡 `synchronize: true`

This is handled by `DB_SYNCHRONIZE` in G1.

> When you restart with synchronize on after R1, R2 and U2, TypeORM changes the tables. `pricePerNight` becomes `decimal`, and `room.number` and `user.roomId` become UNIQUE. If old test rows break these (for example two rooms with number 101), the start fails. Delete those rows, or drop the dev tables.

### G3 🟡 export style: decision only

Agree on one rule and write it down. The current code already follows this one:

- `export default` for one-class-per-file: entities, repositories, services, mappers, modules.
- Named exports for DTOs and enums, re-exported through `dto/index.ts`.

### G4 🟡 validation: ❌ optional

```bash
npm install class-validator class-transformer
```

In `src/main.ts`, before `app.listen`:

```ts
import { ValidationPipe } from '@nestjs/common';

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
```

Example for `create-users.dto.ts`. The other DTOs work the same way: `@IsInt()`, `@IsEnum(RoomsType)`, `@IsOptional()` and so on.

```ts
import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @Matches(/^\+?[0-9]{7,15}$/, { message: 'phone must be 7-15 digits' })
  phone: string;
}
```

### G5 🟡 unit tests: ❌ optional

Put a spec file next to the service, for example `src/modules/users/users.service.spec.ts`, and run it with `npm test`. It uses `vi.fn()` mocks, so no database is needed. This example covers the booking rules (U17):

```ts
import { ConflictException } from '@nestjs/common';

import UsersService from './users.service.js';
import UsersRepository from './users.repository.js';
import User from './users.entity.js';
import { UsersMapper } from './dto/index.js';
import RoomsService from '../rooms/rooms.service.js';
import Room from '../rooms/rooms.entity.js';
import { RoomsMapper } from '../rooms/dto/index.js';
import { RoomsType } from '../rooms/enum/room.enum.js';

function makeRoom(id = 10, isBooked = false): Room {
  const room = new Room();
  room.id = id;
  room.number = 100 + id;
  room.numberOfRooms = 2;
  room.type = RoomsType.STANDARD;
  room.pricePerNight = 99.9;
  room.isBooked = isBooked;
  return room;
}

function makeUser(id = 1, room: Room | null = null): User {
  const user = new User();
  user.id = id;
  user.name = 'Anna';
  user.email = `user${id}@mail.com`;
  user.password = 'hash';
  user.phone = '+491234567';
  user.room = room;
  user.active = true;
  return user;
}

describe('UsersService.bookRoom', () => {
  const repository = {
    save: vi.fn(async (user: User) => user),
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

  it('links a free room to the user', async () => {
    repository.findUserById.mockResolvedValue(makeUser());
    roomsService.bookRoom.mockResolvedValue(makeRoom(10, true));

    const result = await service.bookRoom(1, 10);

    expect(result.room?.id).toBe(10);
  });

  it('rejects when the user already has a room', async () => {
    repository.findUserById.mockResolvedValue(makeUser(1, makeRoom(5, true)));

    await expect(service.bookRoom(1, 10)).rejects.toBeInstanceOf(ConflictException);
    expect(roomsService.bookRoom).not.toHaveBeenCalled();
  });

  it('rejects when the room is already booked', async () => {
    repository.findUserById.mockResolvedValue(makeUser());
    roomsService.bookRoom.mockRejectedValue(new ConflictException());

    await expect(service.bookRoom(1, 10)).rejects.toBeInstanceOf(ConflictException);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
```

### G6 🟡 formatting

After all changes, run:

```bash
npm run format
```

### G7 🟡 commit

```bash
npm run lint && npm test && npm run build
git add -A
git status        # .env must NOT be in the list
git commit -m "Fix users/rooms modules: booking logic, module wiring"
git push
```

---

## 5. Checklist

| ID | Sev | Status | Short fix |
|----|-----|--------|-----------|
| U1 | 🔴 | ✅ | |
| U2 | 🔴 | ✅ | |
| U3 | 🟠 | ❌ | `room: Room \| null` |
| U4 | 🔴 | ✅ | |
| U5 | 🔴 | ✅ | |
| U6 | 🟡 | ✅ | |
| U7 | 🔴 | ✅ | |
| U8 | 🟠 | ⚠️ | mapper fills `name` and `active` (U12); add `;` in the DTO |
| U9 | 🟠 | ⚠️ | service really assigns `newName` and `newPhone` |
| U10 | 🟡 | ✅ | |
| U11 | 🟡 | ✅ | |
| U12 | 🔴 | ❌ | null-safe room mapping |
| U13 | 🟠 | ✅ | |
| U14 | 🟡 | ⚠️ | `entitity` → `entity` in the service |
| U15 | 🟡 | ❌ | `createUser` / `createRoom` → `save` |
| U16 | 🟠 | ⚠️ | `findUserByRoomId` → `findOne`, returns `User \| null` |
| U17 | 🔴 | ❌ | `bookRoom` and `cancelBooking` with ids; inject `RoomsService` |
| U18 | 🔴 | ⚠️ | also free the room on delete |
| U19 | 🟠 | ✅ | |
| U20 | 🟠 | ✅ | |
| U21 | 🟠 | ❌ | 404/409 in update, delete, restore |
| U22 | 🟠 | ❌ | duplicate-email check, return the saved entity |
| U23 | 🟡 | ❌ | bcrypt (optional) |
| U24 | 🟡 | ✅ | |
| R1 | 🟠 | ❌ | `@Column({ unique: true })` |
| R2 | 🟠 | ❌ | `decimal(10,2)` + transformer |
| R3 | 🟡 | ⏭️ | not applied: Room fields are fixed by the task |
| R4 | 🟡 | ❌ | English comments (optional) |
| R5 | 🟡 | ✅ | keep `STANDARD` |
| R6 | 🟠 | ❌ | `isBooked = false` |
| R7 | 🟡 | ❌ | `mapEntityListToRoomResponseDtoList` |
| R8 | 🟡 | ❌ | `UpdateRoomDto` (optional) |
| R9 | 🟡 | ✅ | |
| R10 | 🟡 | ❌ | `findRoomByNumber`, `findFreeRooms` |
| R11 | 🔴 | ✅ | |
| R12 | 🔴 | ❌ | `markAsBooked` / `markAsFree`, `bookRoom` / `releaseRoom` |
| R13 | 🟠 | ❌ | `NotFoundException` |
| R14 | 🟠 | ❌ | `setRoomType` via `getEntityById` |
| R15 | 🟠 | ❌ | `deleteRoom` refuses a booked room |
| R16 | 🟠 | ❌ | duplicate room-number check |
| Modules | 🔴 | ❌ | providers, imports and exports (section 3) |
| G1 | 🟠 | ❌ | `@nestjs/config` + `.env` |
| G2 | 🟡 | ❌ | `DB_SYNCHRONIZE` |
| G3 | 🟡 | — | team decision |
| G4 | 🟡 | ❌ | class-validator (optional) |
| G5 | 🟡 | ❌ | spec file (optional) |
| G6 | 🟡 | ❌ | `npm run format` |
| G7 | 🟡 | ❌ | commit |
