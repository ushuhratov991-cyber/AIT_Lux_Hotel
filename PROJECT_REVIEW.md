n mb    # AIT Lux Hotel: project review (Users and Rooms modules)

Review date: 2026-12-10, branch `U.S/users-module`, including uncommitted changes.
Out of scope: controllers.

What was checked:

- `npx tsc -p tsconfig.build.json --noEmit`: **passes** (no TypeScript errors).
- `npx oxlint src/`: 1 warning (`RoomsService` is declared but never used, because it is not exported).
- `npx prettier --check "src/**/*.ts"`: 16 files flagged. This is mostly CRLF line endings from Windows; `.gitattributes` already normalizes them to LF on commit, so run `npm run format` before committing.

The code compiles. The problems below are in TypeORM decorators, Nest wiring (DI), and business logic, which the TypeScript compiler cannot catch.

Severity:
🔴 breaks the app or a required feature
🟠 logic bug or wrong behaviour
🟡 naming, style, or nice to have

---

## 1. Users module

### `src/modules/users/users.entitity.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| U1 | 🔴 | Line 5: `Entity();` is missing the `@`. The function is called and its result thrown away, so `User` is **not an entity**. TypeORM will fail with `EntityMetadataNotFoundError: No metadata for "User"` when the repository is used, and no `user` table is created. | `@Entity()` |
| U2 | 🔴 | `@OneToOne(() => Room)` has no `@JoinColumn()`. In a one-to-one relation the owning side **must** have `@JoinColumn()`, otherwise no `roomId` column is created and the relation cannot be saved. | `@OneToOne(() => Room, { nullable: true })` and `@JoinColumn()`. TypeORM puts a **UNIQUE** constraint on that FK column, which enforces "one room, one user" at database level. |
| U3 | 🟠 | `room: Room`. A user can exist without a room, so the value can be `null`. | `room: Room \| null;` |
| U4 | 🔴 | `@Column() active: boolean` has no default, and the create mapper never sets it. INSERT fails with a NOT NULL violation. | `@Column({ default: true })` |
| U5 | 🔴 | `@Column() name: string` is NOT NULL, but `CreateUserDto` has no `name` and the mapper never sets it. INSERT fails. | Add `name` to `CreateUserDto` and to the mapper (see U7). |
| U6 | 🟡 | File name typo: `users.entitity.ts`. | Rename to `users.entity.ts` and update all imports (module, repository, service, mapper). |

### `src/modules/users/dto/`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| U7 | 🔴 | `CreateUserDto` has no `name` field, although the task requires `name`. | `name: string; email: string; password: string; phone: string;` |
| U8 | 🟠 | `UserResponseDto` has no `name` or `active` fields, and `room` is typed as always present. | `id, name, email, phone, active, room: RoomResponseDto \| null` (never `password`, which it already leaves out). |
| U9 | 🟠 | `UpdateUsersDto` fields are required. In `updateUser`, a partial update would write `undefined` into `name` or `phone`. | Make them optional (`newName?: string; newPhone?: string;`) and in the service assign only the fields that were sent. |
| U10 | 🟡 | `UserResponseDto` imports `RoomResponseDto` by a deep path. | It can import from `../../../rooms/dto/index.js`. This is optional, but consistent with the barrel file. |
| U11 | 🟡 | `users-mapper.dto.ts`: a mapper is not a DTO. | Rename to `users.mapper.ts`, or `dto/users.mapper.ts`. Optional. |

### `src/modules/users/dto/users-mapper.dto.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| U12 | 🔴 | `mapEntityToUsersResponseDto` calls `roomsMapper.mapRoomEntityToDto(entitity.room)` without checking for a room. Any user **without a room** crashes with `Cannot read properties of undefined (reading 'id')`. That covers every new user, because `createUser` returns the mapped entity right after saving. | `room: entity.room ? this.roomsMapper.mapRoomEntityToDto(entity.room) : null` |
| U13 | 🟠 | `mapUserCreateDtoToEntity` does not map `name`, and does not set `active`. | Map `name`. Set `active = true`, or rely on the column default from U4. |
| U14 | 🟡 | Typos: `entitity`, `entitityList`. | `entity`, `entityList`. |

### `src/modules/users/users.repository.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| U15 | 🟡 | `createUser()` is also used for updates in the service. | Rename to `save()`, or add a separate `updateUser()`. Optional, for readability. |
| U16 | 🟠 | There is no way to find a user by room, or by email (to check for duplicate emails before insert). | Add `findUserByEmail(email)` and `findUserByRoomId(roomId)`, which are useful for booking checks. |

### `src/modules/users/users.service.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| U17 | 🔴 | **The booking logic is missing.** This is the main requirement of the task: one user can book only one room, one room can be booked by only one user, and a booked room cannot be booked again. | Add `bookRoom(userId, roomId)` and `cancelBooking(userId)`. See section 3. |
| U18 | 🔴 | `deleteUserById` calls `this.createUser(userDelete)`, the **service** method that takes a `CreateUserDto`, instead of `this.repository.createUser(userDelete)`. It compiles only because `User` happens to have `email`, `password` and `phone`. At runtime it builds a **new** entity without an `id`, so it tries to INSERT a duplicate user (unique email error) and the original user is never deactivated. | `await this.repository.createUser(userDelete)`. Also free the room: set `room.isBooked = false` and `user.room = null`. |
| U19 | 🟠 | `getActiveEntityById` does not check `active`, so deactivated users are returned. | `if (!user \|\| !user.active) throw new NotFoundException(...)` |
| U20 | 🟠 | `throw new Error()` has no message, and Nest turns it into a 500. | `throw new NotFoundException(\`User with id ${id} not found\`)` from `@nestjs/common` |
| U21 | 🟠 | `updateUser`, `deleteUserById` and `restoreUserById` do nothing when the user is not found, and the caller cannot tell. | Use `getActiveEntityById` or throw `NotFoundException`. |
| U22 | 🟠 | `createUser` does not check for a duplicate email, so the database error becomes a 500. | Check with `findUserByEmail` and throw `ConflictException`. |
| U23 | 🟡 | `password` is stored in plain text. | Hash it, for example with `bcrypt`. Optional for this practice task. |
| U24 | 🟡 | Typo: `userResotore`. | `userRestore` |

---

## 2. Rooms module

### `src/modules/rooms/rooms.entity.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| R1 | 🟠 | Room `number` is not unique, so two rooms can have number 101. | `@Column({ unique: true })` |
| R2 | 🟠 | `pricePerNight` uses `@Column()` with `number`, which is an **integer** in Postgres. A price like 99.90 fails or is rounded. | `@Column({ type: 'decimal', precision: 10, scale: 2 })`. Note that `pg` returns decimals as strings, so add a transformer or use `type: 'float'`. |
| R3 | 🟡 | There is no inverse side for the user, so you cannot load "who booked this room" from `Room`. | Optional: `@OneToOne(() => User, (user) => user.room) user: Relation<User>;`. Use TypeORM's `Relation<>` wrapper: this project is ESM with `emitDecoratorMetadata`, so a plain `user: User` type between two entity files that import each other causes a `ReferenceError` at startup. |
| R4 | 🟡 | Comments are in transliterated Russian (`//nomer`). | Optional: English comments, or remove them. |

### `src/modules/rooms/enum/room.enum.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| R5 | 🟡 | The task says `STANDART`, the code says `STANDARD`. | `STANDARD` is the correct spelling. Keep it, but agree on it with your team. |

### `src/modules/rooms/dto/`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| R6 | 🟠 | `rooms-mapper.dto.ts` line 15: `mapDtoToEntity` sets `isBooked = true`, so **every new room is created as already booked** and nobody can book it. | `roomEntity.isBooked = false`, or remove the line and rely on `@Column({ default: false })`. |
| R7 | 🟡 | The method is named `mapEntityListToUserResponseDtoList`, copied from users. | `mapEntityListToRoomResponseDtoList` |
| R8 | 🟡 | There is no update DTO. | Optional: `UpdateRoomDto` (`pricePerNight?`, `type?`, `numberOfRooms?`). |
| R9 | 🟡 | `dto/index.ts` has a leading empty line and inconsistent spacing. | Run `npm run format`. |

### `src/modules/rooms/rooms.repository.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| R10 | 🟡 | There is no lookup by room number or by booked state. | Optional: `findRoomByNumber(number)` (for the unique check in create) and `findFreeRooms()` (`where: { isBooked: false }`). |

### `src/modules/rooms/rooms.service.ts`

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| R11 | 🔴 | The class is **never exported**. The last line `export default RoomsService;` is missing, and oxlint reports it as unused. Nothing can import it or register it. | Add `export default RoomsService;` |
| R12 | 🔴 | There are no booking methods, so `UsersService` has nothing to call. | Add `bookRoom(id)`, which throws `ConflictException` if `isBooked`, otherwise sets it to `true` and saves; and `releaseRoom(id)`, which sets `isBooked = false`. They can return or take the `Room` entity so `UsersService` can link it. |
| R13 | 🟠 | `throw new Error()` has no message, and Nest turns it into a 500. | `throw new NotFoundException(\`Room with id ${id} not found\`)` |
| R14 | 🟠 | `setRoomType` uses `findRoomById` and does nothing when the room is not found. | Use `getEntityById(id)`, which throws 404. |
| R15 | 🟠 | There is no delete method, although the repository has `deleteRoomById`. | Add `deleteRoom(id)`, which refuses (`ConflictException`) when the room is booked. |
| R16 | 🟠 | `createRoom` does not check for a duplicate room number. | Check with `findRoomByNumber` and throw `ConflictException`. |

---

## 3. The relation between the modules (booking)

Requirement recap:

- `User.room` refers to `Room` (one-to-one).
- One user can have at most one room.
- One room can have at most one user.
- A room that is already booked cannot be booked by another user.

What is needed:

1. **Entity**: `User.room` with `@OneToOne(() => Room, { nullable: true })` and `@JoinColumn()` (U2). The unique FK enforces the rule in the database even if two requests run at the same time.
2. **`RoomsService`**: `bookRoom(roomId)` and `releaseRoom(roomId)` (R12).
3. **`UsersService.bookRoom(userId, roomId)`**, which should:
   1. load the active user (404 if missing);
   2. if `user.room` is set, throw `ConflictException('User already has a booked room')`;
   3. load the room (404 if missing);
   4. if `room.isBooked`, throw `ConflictException('Room is already booked')`;
   5. set `room.isBooked = true` and `user.room = room`, then save both.
   Ideally do this in **one transaction** (`dataSource.transaction(...)`), so a crash cannot leave `isBooked = true` with no user linked.
4. **`UsersService.cancelBooking(userId)`**: set `room.isBooked = false` and `user.room = null`, then save both.
5. **`UsersService.deleteUserById`** must also release the user's room (U18).
6. **Dependency direction**: keep it one way, Users → Rooms. `UsersModule` imports `RoomsModule`; `RoomsModule` must **not** import `UsersModule`. Otherwise you get a circular dependency and need `forwardRef()`.

---

## 4. What each module file should contain

Right now **both module files register almost nothing**. `RoomsModule` provides only the repository, and `UsersModule` provides nothing. Services and mappers cannot be injected anywhere until this is fixed.

### `src/modules/rooms/rooms.module.ts`

```ts
@Module({
  imports: [TypeOrmModule.forFeature([Room])],
  // controllers: [RoomsController],          // later
  providers: [RoomsRepository, RoomsService, RoomsMapper],
  exports: [RoomsService, RoomsMapper],
})
class RoomsModule {}
export default RoomsModule;
```

| Key | Content | Why |
|-----|---------|-----|
| `imports` | `TypeOrmModule.forFeature([Room])` (already there) | provides `Repository<Room>` for `@InjectRepository(Room)` |
| `providers` | `RoomsRepository` (already there), **`RoomsService`**, **`RoomsMapper`** (missing) | everything with `@Injectable()` in this module |
| `exports` | **`RoomsService`**, **`RoomsMapper`** (missing) | `UsersMapper` injects `RoomsMapper`; `UsersService` needs `RoomsService` for booking. Without the export, Nest fails at startup with `Nest can't resolve dependencies of the UsersMapper (?)`. Export `RoomsRepository` too if you decide `UsersService` should use it directly. |

### `src/modules/users/users.module.ts`

```ts
@Module({
  imports: [TypeOrmModule.forFeature([User]), RoomsModule],
  // controllers: [UsersController],          // later
  providers: [UsersRepository, UsersService, UsersMapper],
  exports: [UsersService],
})
class UsersModule {}
export default UsersModule;
```

| Key | Content | Why |
|-----|---------|-----|
| `imports` | `TypeOrmModule.forFeature([User])` (already there), **`RoomsModule`** (missing) | gives access to the exported `RoomsMapper` and `RoomsService` |
| `providers` | **`UsersRepository`**, **`UsersService`**, **`UsersMapper`** (all missing) | everything with `@Injectable()` in this module |
| `exports` | `UsersService` | optional now; needed later if another module (auth, for example) uses users |

### `src/app.module.ts`

This file is correct: `imports: [DBModule, UsersModule, RoomsModule]`. With `autoLoadEntities: true`, the entities come from each `forFeature`, so nothing else is needed.

---

## 5. General and project-level

| # | Sev | Problem | What it should be |
|---|-----|---------|-------------------|
| G1 | 🟠 | `src/utils/db.ts` hard-codes the DB password (`qwerty007`), and it is committed to GitHub. | Use `@nestjs/config` with `TypeOrmModule.forRootAsync` and read the values from `.env`, which is already in `.gitignore`. Change the password if this repo is public. |
| G2 | 🟡 | `synchronize: true` | Fine for practice; never use it in production. |
| G3 | 🟡 | Default and named exports are mixed. Classes use `export default`, DTOs use named exports. | Pick one convention for the team. Nest's convention is named exports. |
| G4 | 🟡 | There is no input validation on DTOs. | Optional for this task: `class-validator` with `ValidationPipe`, or a Standard Schema library (Zod and others) with `StandardSchemaValidationPipe`. |
| G5 | 🟡 | There are no unit tests (`*.spec.ts`). | Optional: at least test `UsersService.bookRoom`, including the "room already booked" and "user already has a room" cases. |
| G6 | 🟡 | Prettier formatting and CRLF line endings | `npm run format` before committing. |
| G7 | 🟡 | `rooms/dto/index.ts`, `rooms/rooms.service.ts` and `users/dto/index.ts` are untracked, and the user files are modified. | Commit them; teammates on GitHub do not have them yet. |

---

## 6. Fix order (suggested)

1. U1 `@Entity()`, U2 `@JoinColumn()`, U4 `active` default, U5/U7 `name` in the DTO and mapper.
2. R11 export `RoomsService`; R6 `isBooked = false`.
3. Section 4: fill in both module files (providers, imports, exports).
4. U12 null-safe room mapping; U18 the wrong `createUser` call.
5. Section 3: booking logic (`bookRoom` and `cancelBooking`) in both services.
6. Exceptions (`NotFoundException` and `ConflictException`), then the 🟡 items.
