# Async functions: why each one exists and what it does

This file explains every `async` function in the Users and Rooms modules: the repositories, the services and the controllers. For each one it says why the project needs it and what it does in the request flow.

It describes the code as it was on 2026-12-15. There are 45 async functions, and 2 of them are never called (see [Unused functions](#5-unused-functions)).

---

## 1. Why these functions are `async` at all

Every request ends in a call to Postgres. TypeORM's `save`, `find`, `findOne`, `update` and `delete` don't return data straight away. They return a `Promise`, because the database answers later, over the network. A function that waits for a Promise with `await` has to be `async`, and that also makes it return a Promise. So `async` moves up the chain:

```
TypeORM (Promise) → Repository (async) → Service (async) → Controller (async) → Nest sends the response
```

- **Repository:** `async` because it calls TypeORM.
- **Service:** `async` because it calls the repository, or another async service method.
- **Controller:** `async` because it calls the service. Nest waits for the Promise and sends what it resolves to as the response body. If the Promise is rejected with an `HttpException` (`NotFoundException`, `ConflictException`), Nest turns it into the matching HTTP error (404, 409).

The **mappers** (`UsersMapper`, `RoomsMapper`) are **not** async. They only copy fields between objects in memory and never touch the database, so they have nothing to wait for. A function only needs `async` when it waits for something.

### The job of each layer

| Layer | Knows about | Its job |
|---|---|---|
| Repository | TypeORM, the entity | Talks to the database: one query per method, no business rules, no HTTP errors |
| Service | Repository, mapper, other services | Business rules (booking rules, uniqueness, soft delete), throws `NotFoundException` / `ConflictException`, returns DTOs |
| Controller | Service, DTOs, pipes | HTTP: URL, method, status code, turns params into the right types, passes the body to the service |

---

## 2. Repositories: talking to the database

Repository methods return **entities** (`User`, `Room`) or `null`. They never throw "not found". They return `null` and let the service decide what that means.

### `UsersRepository` ([users.repository.ts](src/modules/users/users.repository.ts))

| Method | TypeORM call | Called by | Why it is needed |
|---|---|---|---|
| `createUser(user)` | `repo.save(user)` | `UsersService.createUser`, `updateUser`, `restoreUserById`, `bookRoom`, `unlinkRoomAndSave` | It does more than create. `save` **inserts** when the entity has no `id` and **updates** when it has one. It is the single "write a user" method, used for create, update, restore, book and cancel. |
| `findAllActiveUsers()` | `repo.find({ where: { active: true }, relations: { room: true } })` | `UsersService.getAllActiveUsers` | `GET /users` must not show soft-deleted users. Loading `room` lets the response show which room each user holds. |
| `findUserById(id)` | `repo.findOne({ where: { id }, relations: { room: true } })` | `UsersService.getActiveEntityById`, `restoreUserById` | Loads one user **with the room**, active or not. Restore needs inactive users too, so the "active" check is done in the service, not here. |
| `findUserByEmail(email)` | `repo.findOne({ where: { email } })` | `UsersService.createUser` | Two users must not share an email. Checking first gives a clear 409 instead of a database error. |
| `findUserByRoomId(roomId)` | `repo.findOne({ where: { room: { id: roomId } } })` | `UsersService.bookRoom` | Booking rule: **one room can be booked by only one user.** It looks for the user who already holds the room, using the `roomId` foreign key. |
| `deleteUserById(id)` | `repo.delete(id)` | **nobody** | Unused. Users are soft-deleted instead; see section 5. |

### `RoomsRepository` ([rooms.repository.ts](src/modules/rooms/rooms.repository.ts))

| Method | TypeORM call | Called by | Why it is needed |
|---|---|---|---|
| `createRoom(room)` | `repo.save(room)` | `RoomsService.createRoom`, `setRoomType` | Same as `createUser`: insert or update. `setRoomType` uses it to save the changed type. |
| `findAllRooms()` | `repo.find()` | `RoomsService.getAllRooms` | Data for `GET /rooms`. |
| `findFreeRooms()` | `repo.find({ where: { isBooked: false } })` | **nobody** | Unused; see section 5. |
| `findRoomById(id)` | `repo.findOneBy({ id })` | `RoomsService.getEntityById` | Loads one room. Every room operation that takes an id starts here. |
| `findRoomByNumber(number)` | `repo.findOneBy({ number })` | `RoomsService.createRoom` | Two rooms must not share a number. The column is also `unique`, but checking first gives a clear 409 instead of a 500 from the database. |
| `markAsBooked(id)` | `repo.update({ id, isBooked: false }, { isBooked: true })` → `affected > 0` | `RoomsService.bookRoom` | **The most important method in the project.** It is a single conditional `UPDATE ... WHERE isBooked = false`. If two users book the same room at the same moment, Postgres lets only one `UPDATE` change the row. That one gets `affected = 1` (`true`) and the other gets `0` (`false`). This enforces "a booked room can't be booked by someone else" even under race conditions. A "read, check, then save" approach could not. |
| `markAsFree(id)` | `repo.update({ id }, { isBooked: false })` | `RoomsService.releaseRoom` | Sets the room's flag back to free when a booking ends (cancel or user delete). |
| `deleteRoomById(id)` | `repo.delete(id)` | `RoomsService.deleteRoom` | Removes the room row for `DELETE /rooms/:id`. Rooms are really deleted, not soft-deleted. |

---

## 3. Services: business rules

Service methods come in two kinds:

- **Helpers that return an entity** (`getEntityById`, `getActiveEntityById`, `RoomsService.bookRoom`). Other service methods use them. They turn `null` into a 404 once, so no other method repeats that check.
- **Public methods that return a DTO**. Controllers call these. They finish with the mapper, so the controller never sees an entity. This matters for users: the entity has `password`, and the DTO doesn't.

### `RoomsService` ([rooms.service.ts](src/modules/rooms/rooms.service.ts))

| Method | Calls | Called by | Role |
|---|---|---|---|
| `createRoom(dto)` | `findRoomByNumber` → mapper → `createRoom` | `RoomsController.registerRoomRequest` | Rejects a duplicate number (409), builds the entity from the DTO, saves it and returns a `RoomResponseDto`. `save` fills `entity.id`, so mapping the same `entity` afterwards includes the new id. |
| `getAllRooms()` | `findAllRooms` → mapper | `RoomsController.getAllRoomsRequest` | List of rooms as DTOs. |
| `getEntityById(id)` | `findRoomById` | `getRoomById`, `setRoomType`, `bookRoom`, `deleteRoom` | **Shared 404 guard.** Every room operation that takes an id uses it, so "Room with id X was not found" is written once. Returns the entity, not a DTO, because the callers need to change or check it. |
| `getRoomById(id)` | `getEntityById` → mapper | `RoomsController.getRoomByIdRequest` | One room as a DTO. |
| `setRoomType(id, type)` | `getEntityById` → `createRoom` (save) | `RoomsController.setRoomTypeRequest` | Changes the room type (STANDARD / PREMIUM / LUX). Returns nothing, so the controller answers 204. |
| `bookRoom(id)` | `getEntityById` → `markAsBooked` | `UsersService.bookRoom` **only** | Changes the room side of a booking. `getEntityById` gives 404 for an unknown room. The `room.isBooked` check gives a fast 409. `markAsBooked` is the real guard against a race. Returns the `Room` **entity** because `UsersService` has to put it into `user.room`. There is no rooms route for it any more: booking a room without a user was bug C6. |
| `releaseRoom(id)` | `markAsFree` | `UsersService.bookRoom` (rollback), `unlinkRoomAndSave` | Changes the room side of ending a booking. Like `bookRoom`, it is a helper for `UsersService` only. |
| `deleteRoom(id)` | `getEntityById` → `deleteRoomById` | `RoomsController.deleteRoomRequest` | Refuses to delete a booked room (409). Otherwise a user would point to a room that no longer exists. |

### `UsersService` ([users.service.ts](src/modules/users/users.service.ts))

| Method | Calls | Called by | Role |
|---|---|---|---|
| `createUser(dto)` | `findUserByEmail` → mapper → `createUser` | `UsersController.createUserRequest` | Rejects a duplicate email (409), saves the new user and returns a DTO without the password. |
| `getAllActiveUsers()` | `findAllActiveUsers` → mapper | `UsersController.getAllActiveUsersRequest` | List of active users as DTOs. |
| `getActiveEntityById(id)` | `findUserById` | `getUserById`, `updateUser`, `deleteUserById`, `bookRoom`, `cancelBooking` | **Shared "exists and is active" guard.** It turns a missing **or** soft-deleted user into 404. Without it, a deleted user could still be updated or book a room. |
| `getUserById(id)` | `getActiveEntityById` → mapper | `UsersController.getUserByIdRequest` | One active user as a DTO. |
| `updateUser(id, dto)` | `getActiveEntityById` → `createUser` (save) | `UsersController.updateUserRequest` | Changes only the fields that were sent (`newName`, `newPhone`). The `if` checks skip `undefined` and `null`, so a partial update keeps the other fields. |
| `deleteUserById(id)` | `getActiveEntityById` → `unlinkRoomAndSave` | `UsersController.deleteUserRequest` | **Soft delete:** sets `active = false` and frees the user's room. It does not remove the row, so the user can be restored. Deleting a missing or already-deleted user gives 404. |
| `restoreUserById(id)` | `findUserById` → `createUser` (save) | `UsersController.restoreUserRequest` | The opposite of delete. It uses `findUserById`, **not** `getActiveEntityById`, because the user it looks for is inactive. A missing user gives 404; an already active user gives 409. |
| `bookRoom(userId, roomId)` | `getActiveEntityById` → `findUserByRoomId` → `roomsService.bookRoom` → `createUser` (save), and `roomsService.releaseRoom` if that save fails | `UsersController.bookRoomRequest` | **The booking entry point.** In order: (1) the user must exist and be active; (2) **one user, one room**: `user.room` must be empty; (3) **one room, one user**: nobody may already hold the room; (4) the room flag is set atomically; (5) `user.room` is saved, which writes `roomId`. The `try/catch` is a rollback. If step 5 fails (for example, the unique `roomId` constraint loses a race), the room set in step 4 is freed again, so the room is never marked booked with nobody in it. |
| `unlinkRoomAndSave(user)` *(private)* | `createUser` (save) → `roomsService.releaseRoom` | `deleteUserById`, `cancelBooking` | **The one place where a user loses a room.** It clears `user.room` and saves the user first, then frees the room. In this order, if something fails half-way, the worst result is a room marked booked with no user, which is easy to find and fix. The other order could leave a free room that a user still points to, and then two users could end up in it. It is `private` because nothing outside this service should end a booking without it. |
| `cancelBooking(userId)` | `getActiveEntityById` → `unlinkRoomAndSave` | `UsersController.cansaleBookingRequest` | Ends a booking. A user with no room gives 409. |

**Why the booking is split between two services:** a booking is stored in two places, `user.roomId` (owned by Users) and `room.isBooked` (owned by Rooms). `UsersModule` imports `RoomsModule`, never the other way round. So `UsersService` controls the whole booking and calls `RoomsService.bookRoom` / `releaseRoom` for the room half. `RoomsService` knows nothing about users.

---

## 4. Controllers: HTTP endpoints

Controller methods contain no logic. Each one takes the request apart (path params through pipes, body through `ValidationPipe` and the DTO), calls **one** service method and returns the result. `@HttpCode` sets the status when the default isn't right: 201 for `POST`, 204 when there's no body.

### `RoomsController` ([rooms.controller.ts](src/modules/rooms/rooms.controller.ts))

| Route | Method | Calls | Response |
|---|---|---|---|
| `POST /rooms` | `registerRoomRequest` | `RoomsService.createRoom` | 201 + room |
| `GET /rooms` | `getAllRoomsRequest` | `RoomsService.getAllRooms` | 200 + list |
| `GET /rooms/:id` | `getRoomByIdRequest` | `RoomsService.getRoomById` | 200 + room / 404 |
| `PUT /rooms/:id/type/:roomType` | `setRoomTypeRequest` | `RoomsService.setRoomType` | 204 / 400 for a wrong type (`ParseEnumPipe`) / 404 |
| `DELETE /rooms/:id` | `deleteRoomRequest` | `RoomsService.deleteRoom` | 200, empty body / 404 / 409 if booked |

There is no rooms route for booking or release. Booking always goes through `/users`, because a booking needs a user.

### `UsersController` ([users.controller.ts](src/modules/users/users.controller.ts))

| Route | Method | Calls | Response |
|---|---|---|---|
| `POST /users` | `createUserRequest` | `UsersService.createUser` | 201 + user / 409 for a duplicate email |
| `GET /users` | `getAllActiveUsersRequest` | `UsersService.getAllActiveUsers` | 200 + list |
| `GET /users/:id` | `getUserByIdRequest` | `UsersService.getUserById` | 200 + user / 404 ⚠️ |
| `PUT /users/:id` | `updateUserRequest` | `UsersService.updateUser` | 200 + user / 404 ⚠️ |
| `DELETE /users/:id` | `deleteUserRequest` | `UsersService.deleteUserById` | 200, empty body / 404 |
| `PUT /users/:id/restore` | `restoreUserRequest` | `UsersService.restoreUserById` | 200 + user / 404 / 409 |
| `PUT /users/:userId/book/:roomId` | `bookRoomRequest` | `UsersService.bookRoom` | 200 + user with room / 404 / 409 |
| `PUT /users/:userId/cancel-booking` | `cansaleBookingRequest` | `UsersService.cancelBooking` | 200 + user / 404 / 409 |

⚠️ **These two routes never reach their service method yet.** `GET /users/:id` uses `ParseArrayPipe` (issue **C1**) and `PUT /users/:id` uses `ParseBoolPipe` (issue **C2**). Both pipes reject a number, so the request ends with 400 before the controller method runs. Replace them with `ParseIntPipe`, as shown in [PROJECT_FIXES.md](PROJECT_FIXES.md).

---

## 5. Unused functions

| Function | Why it isn't called | What to do |
|---|---|---|
| `UsersRepository.deleteUserById` (hard delete) | `UsersService.deleteUserById` soft-deletes (`active = false`), so the row is never removed. A hard delete would also skip `unlinkRoomAndSave`, and the room would stay `isBooked = true` with nobody in it. It shares its name with the service method, which makes it easy to call by mistake. | Remove it, or keep it only if you later want a real "delete for good" admin route. That route would have to free the room first. |
| `RoomsRepository.findFreeRooms` | No service method or route uses it. | Optional (issue **R10**). Add `RoomsService.getFreeRooms()` and `GET /rooms/free` if the frontend should get only free rooms from the server, or remove it. Booking works without it. |

---

## 6. One full request, step by step

`PUT /users/1/book/5`, with user 1 active and without a room, and room 5 free:

```
UsersController.bookRoomRequest(1, 5)                 ParseIntPipe: "1" → 1, "5" → 5
└─ UsersService.bookRoom(1, 5)
   ├─ getActiveEntityById(1)
   │  └─ UsersRepository.findUserById(1)              SELECT user + room      → User, room = null
   ├─ user.room is null                               ✔ one user, one room
   ├─ UsersRepository.findUserByRoomId(5)             SELECT user by roomId   → null
   │                                                  ✔ one room, one user
   ├─ RoomsService.bookRoom(5)
   │  ├─ getEntityById(5)
   │  │  └─ RoomsRepository.findRoomById(5)           SELECT room             → Room, isBooked = false
   │  └─ RoomsRepository.markAsBooked(5)              UPDATE ... WHERE isBooked = false → affected 1 ✔
   ├─ user.room = room
   ├─ UsersRepository.createUser(user)                UPDATE user SET roomId = 5
   └─ mapper.mapEntityToUsersResponseDto(user)        (sync, no password)
→ 200 { id: 1, ..., room: { id: 5, ..., isBooked: true } }
```

Where it can stop:

- user missing or inactive → 404
- user already has a room → 409
- someone holds room 5 → 409
- room 5 missing → 404
- room flag already set → 409
- user save fails → room freed again, error passed on
