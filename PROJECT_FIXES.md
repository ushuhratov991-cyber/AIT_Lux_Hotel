# AIT Lux Hotel: how to fix the open issues

Updated on 2026-12-18 for the current code on branch `U.S/users-module`, including uncommitted changes. This document only demonstrates the fixes: **no source code was changed.**

- **Now**: your code today.
- **Fix**: what to write instead.
- **Why**: the reason.

**How it was checked.** Every "now" result comes from a copy of your current code, running on a temporary in-memory Postgres (PGlite). Every fix was added to a second copy and got the same requests again. Type-check, lint and build pass there. Your own database was not used.

**Related files**

- [EXCEPTIONS_AND_VALIDATION.md](EXCEPTIONS_AND_VALIDATION.md) has the complete fixed files, ready to copy (section 5). It was written before your latest edits to `db.ts` and `create-user.dto.ts`. Where the two documents differ, this one is newer.
- [PROJECT_REVIEW.md](PROJECT_REVIEW.md) is the review of 2026-12-14. It does not contain the new issues B1–B6, C9, D1 and V4–V7.

Severity: 🔴 breaks a required feature or a booking rule · 🟠 wrong behaviour · 🟡 optional

---

## 1. Status

### Open

| # | Sev | Where | Problem |
|---|-----|-------|---------|
| B1 | 🔴 | `UsersService.bookRoom` | One user can book two rooms with two parallel requests |
| B2 | 🔴 | `RoomsService.setRoomType` | Can mark a booked room as free |
| B3 | 🔴 | `UsersService.updateUser` | Can remove the user's booking |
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

Optional items (C8, G5, G7, R8, R10, S1, U14, U23) are in section 7.

### Fixed since 2026-12-14

Each one was tested again today.

| # | What works now |
|---|----------------|
| C3, C4 | Update, restore and cancel have different addresses, and the parameter names match |
| C5 | `PUT /rooms/1/type/PREMIUM` returns 204 |
| C6, C7 | The rooms controller no longer books or releases rooms |
| U18, U21 | Deleting a user frees the room; `DELETE /users/999` returns 404 |
| V2 | `UpdateUsersDto` accepts `newName` alone |
| V3 | `whitelist: true` removes unknown fields: `isBooked` and `active` in the body are ignored |
| R2 | `GET /rooms/1` returns the price as a number |
| G1 (code) | `db.ts` reads the connection settings from `.env`, and the app starts |

---

## 2. Before you start: new files

The fixes below use these small files. Copy them from [EXCEPTIONS_AND_VALIDATION.md](EXCEPTIONS_AND_VALIDATION.md), sections 5.1 to 5.3:

| File | Contains |
|------|----------|
| `src/exceptions/` (5 files) | `EntityNotFoundException` (404), `EntityCreateException` (409), `EntityUpdateException` (409), `BookingConflictException` (409) |
| `src/validation/parse-id.pipe.ts` | `ParseIdPipe`, `PG_INT_MAX` |
| `src/utils/is-unique-violation.ts` | `isUniqueViolation()` |

---

## 3. Bookings (B1–B6)

All six have the same cause. The service reads a row, checks it, and then `repo.save()` compares the whole object with the database and writes every difference. If another request changed the row in between, its change is lost.

The solution is the same one you already use in `markAsBooked`: **one `UPDATE` that writes only the needed column and has the condition in its `WHERE`.** If it changed no row, the service throws an exception.

B1 happened on the first attempt with two normal parallel requests. For B2–B6, the second request was made to run between the first one's read and write. B3 was tested by calling the service directly, because C2 blocks its route.

### B1 🔴 one user, two rooms

**Now:** `PUT /users/1/book/1` and `PUT /users/1/book/2` at the same time both return 200. The user holds room 2, and room 1 stays booked with no guest.

```ts
// users.service.ts, bookRoom
    try {
      await this.repository.createUser(user);
    } catch (error) {
      await this.roomsService.releaseRoom(roomId);
      throw error;
    }
```

**Fix:** a new method in `users.repository.ts` (add `IsNull` to the `typeorm` import):

```ts
  // Links the room only if the user is active and has no room yet
  async linkRoom(userId: number, roomId: number): Promise<boolean> {
    const result = await this.repo.update(
      { id: userId, active: true, room: IsNull() },
      { room: { id: roomId } },
    );

    return (result.affected ?? 0) > 0;
  }
```

and in `users.service.ts`:

```ts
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
```

**Why:** both requests read `user.room = null` before either of them saves, so the `if (user.room)` check passes twice. `linkRoom` repeats the check inside the `UPDATE`, where only one request can win. The other one gets 409, and its room is freed.

### B2 🔴 changing the type cancels a booking

**Now:** if a room is booked while its type is being changed, `isBooked` goes back to `false` although the guest still holds the room. Deleting that room afterwards returns 500.

```ts
  async setRoomType(id: number, typeOfRooms: RoomsType): Promise<void> {
    const room: Room = await this.getEntityById(id);

    room.type = typeOfRooms;
    await this.repository.createRoom(room);
  }
```

**Fix:** in `rooms.repository.ts`

```ts
  // Writes only "type", so it can't overwrite isBooked
  async updateRoomType(id: number, type: RoomsType): Promise<boolean> {
    const result = await this.repo.update({ id }, { type });

    return (result.affected ?? 0) > 0;
  }
```

and in `rooms.service.ts`

```ts
  async setRoomType(id: number, typeOfRooms: RoomsType): Promise<void> {
    const updated: boolean = await this.repository.updateRoomType(
      id,
      typeOfRooms,
    );

    if (!updated) {
      throw new EntityNotFoundException('Room', id);
    }
  }
```

**Why:** `save(room)` also writes the old `isBooked` value. The new method writes only `type`.

### B3 🔴 changing the name cancels a booking

**Now:** if a user books a room while their name is being changed, the user loses the room, and the room stays booked. The cause is `createUser(user)` (which is `save`) at the end of `updateUser`.

**Fix:** in `users.repository.ts`

```ts
  // Writes only name and phone, so it can't overwrite the booking
  async updateUserFields(
    id: number,
    fields: Pick<User, 'name' | 'phone'>,
  ): Promise<boolean> {
    const result = await this.repo.update({ id, active: true }, fields);

    return (result.affected ?? 0) > 0;
  }
```

and in `users.service.ts`

```ts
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
```

**Why:** only `name` and `phone` are written, so `roomId` can't be overwritten.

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

**Fix:** in `users.repository.ts`

```ts
  // Changes "active" only if it has the opposite value now
  async setActive(id: number, active: boolean): Promise<boolean> {
    const result = await this.repo.update({ id, active: !active }, { active });

    return (result.affected ?? 0) > 0;
  }
```

```ts
  // Unlinks the room only if the user still holds exactly this room
  async unlinkRoom(userId: number, roomId: number): Promise<boolean> {
    const result = await this.repo.update(
      { id: userId, room: { id: roomId } },
      { room: null },
    );

    return (result.affected ?? 0) > 0;
  }
```

In `users.service.ts`, `unlinkAndRelease` replaces `unlinkRoomAndSave`:

```ts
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
```

```ts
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
```

```ts
  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    if (!user.room || !(await this.unlinkAndRelease(userId, user.room.id))) {
      throw new BookingConflictException(`user ${userId} has no booked room`);
    }

    user.room = null;
    return this.mapper.mapEntityToUsersResponseDto(user);
  }
```

`restoreUserById` uses `setActive` too:

```ts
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
```

**Why:** the room is freed only if this request really took it from the user. When deleting, the user is made inactive **first**: `linkRoom` requires `active: true`, so no new booking can appear afterwards.

### B6 🟠 deleting a room

**Now:** if the room is booked between the `isBooked` check and the delete, the foreign key stops the delete, and the answer is 500.

**Fix:** in `rooms.repository.ts`

```ts
  // Deletes the room only if it is still free
  async deleteRoomById(id: number): Promise<boolean> {
    const result = await this.repo.delete({ id, isBooked: false });

    return (result.affected ?? 0) > 0;
  }
```

and in `rooms.service.ts`

```ts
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
```

**Why:** the database checks `isBooked` and deletes in one step. The answer is now 409.

---

## 4. Controllers (C1, C2, C9)

**Now** (`users.controller.ts:39` and `:46`)

```ts
    @Param('id', ParseArrayPipe) id: number,
    // ...
    @Param('id', ParseBoolPipe) id: number,
```

**Fix:** use `ParseIdPipe` for **every** `id`, `userId` and `roomId` in both controllers.

```ts
import { ParseIdPipe } from '../../validation/parse-id.pipe.js';

    @Param('id', ParseIdPipe) id: number,
```

Then remove `ParseArrayPipe`, `ParseBoolPipe` and `ParseIntPipe` from the imports. `ParseEnumPipe(RoomsType)` stays as it is.

**Why**

- **C1, C2:** `ParseArrayPipe` expects a list such as `1,2,3`, and `ParseBoolPipe` expects `true` or `false`. Both reject every id.
- **C9:** `ParseIntPipe` would fix C1 and C2, but it accepts `2147483648`. A Postgres `integer` can't hold that number, so the answer is 500. `ParseIdPipe` allows only 1 to 2147483647 and returns 400 for the rest.

---

## 5. Validation and duplicates

### V1 🟠 `CreateRoomDto`

| Field and value | Now |
|-----------------|-----|
| `pricePerNight: -5` or `0` | 201, saved |
| `pricePerNight: 99.999` | The response says 99.999, the database stores 100.00 |
| `pricePerNight: 100000` | 500 |
| `number` or `numberOfRooms`: `2147483648` | 500 |

**Now**

```ts
  @IsNumber({maxDecimalPlaces: 3})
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

### D1 🟠 duplicates at the same moment

**Now:** two parallel `POST /rooms` with the same number return 201 and **500**. `createUser` has the same gap, but its 500 did not appear in the tests.

**Fix** (`rooms.service.ts`)

```ts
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
```

Do the same in `UsersService.createUser`, with `new EntityCreateException('User', 'email')`.

**Why:** both requests look for the number before either of them inserts it, so both find nothing. The `unique` column stops the second insert, and `isUniqueViolation` turns that database error into a 409.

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

`npm test` fails because there are no test files. This file needs no database and works with the fixed service from section 3. All 5 tests pass.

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
    setActive: vi.fn(),
    linkRoom: vi.fn(),
    unlinkRoom: vi.fn(),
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
    repository.linkRoom.mockResolvedValue(true);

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
    repository.linkRoom.mockResolvedValue(false);

    await expect(service.bookRoom(1, 10)).rejects.toBeInstanceOf(
      BookingConflictException,
    );
    expect(roomsService.releaseRoom).toHaveBeenCalledWith(10);
  });

  it('frees the room when its user is deleted', async () => {
    repository.setActive.mockResolvedValue(true);
    repository.findUserById.mockResolvedValue(makeUser(makeRoom(10)));
    repository.unlinkRoom.mockResolvedValue(true);

    await service.deleteUserById(1);

    expect(repository.setActive).toHaveBeenCalledWith(1, false);
    expect(roomsService.releaseRoom).toHaveBeenCalledWith(10);
  });

  it('returns 404 when the user to delete does not exist', async () => {
    repository.setActive.mockResolvedValue(false);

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
| G7 | Run `npm run format`: `create-room.dto.ts` and `decimal.transformer.ts` don't match the Prettier style. |
| R8 | Add an `UpdateRoomDto` and an `updateRoom` method if the price should be editable. |
| R10 | `RoomsRepository.findFreeRooms()` is not used: remove it or add a route. `UsersRepository.deleteUserById()` is not used either: remove it. |
| U14 | Typos `entitity`, `alredy`, `alreadsy`, `cannnot`, `nnot`, `is already exists`. The fixed services no longer contain them. |

U15 (the repository's `createUser` and `createRoom` were also used for updates) is solved by section 3: afterwards they only create.

### Not covered

There is no login: anyone can book, cancel or delete for any user id. The assignment doesn't ask for it, but the API must not be public without it.

---

## 8. Order and checklist

Replace each repository **together with** its service, because the method names change.

| Step | # | Fix | Done |
|------|---|-----|------|
| 1 | G1 | New database password | ☐ |
| 2 | | New files from section 2 | ☐ |
| 3 | C1, C2, C9 | `ParseIdPipe` for every id | ☐ |
| 4 | V1, V4–V7 | The three DTOs | ☐ |
| 5 | B2, B6, D1 | `rooms.repository.ts` and `rooms.service.ts` | ☐ |
| 6 | B1, B3, B4, B5, D1 | `users.repository.ts` and `users.service.ts` | ☐ |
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
