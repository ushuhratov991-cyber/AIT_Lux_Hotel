# AIT Lux Hotel: project review

Review date: 2026-12-14, branch `U.S/users-module`, including uncommitted changes.
Scope: the whole project, **including controllers**. This replaces the review of 2026-12-10, which left controllers out.

How to fix each item: [PROJECT_FIXES.md](PROJECT_FIXES.md).

## Summary

The entities, repositories, module files and the booking logic in the services are now in good shape. The code compiles and lint is clean.

**The main problems are now in the controllers.** 7 of the 15 routes cannot do their job: they always return an error, are never reached, or book a room for nobody. TypeScript cannot see this, because routes and parameter names are plain strings.

How it was checked: the current code was run in a separate copy with a temporary in-memory Postgres, and real HTTP requests were sent to it. Your own database was not used.

| Check | Result |
|-------|--------|
| `tsc` | 0 errors |
| `oxlint` | 0 warnings |
| Prettier | all files formatted |
| App start, database tables | OK |
| `npm test` | **fails: "No test files found"** (G5) |

Severity:
🔴 breaks the app or a required feature
🟠 logic bug or wrong behaviour
🟡 naming, style, or nice to have

---

## 1. Every route, tested

| Route in the code | Result | Issue |
|-------------------|--------|-------|
| `POST /users` | ✅ 201 | |
| `GET /users` | ✅ | |
| `GET /users/:id` | ❌ always 400 | C1 |
| `PUT /users/:updateId` (update) | ❌ always 400 | C2 |
| `PUT /users/:resontoreId` (restore) | ❌ never reached | C3, C4 |
| `PUT /users/:userId` (cancel booking) | ❌ never reached | C3 |
| `PUT /users/:userId/:roomId` (book) | ✅ 200, and 409 when it should | |
| `DELETE /users/:id` | ⚠️ 200, but wrong result | U18, U21 |
| `POST /rooms` | ⚠️ accepts invalid data | V1 |
| `GET /rooms`, `GET /rooms/:id` | ⚠️ the price is a string | R2 |
| `PUT /rooms/:roomsId/set-roomType/:room-type` | ❌ 404 | C5, C4 |
| `PUT /rooms/:bookingId` (book) | ❌ books a room for nobody | C6, C7 |
| `PUT /rooms/:roomReleaseId` (release) | ❌ never reached | C3 |
| `DELETE /rooms/:id` | ✅ | |

---

## 2. Controllers (new)

| # | Sev | File | Problem |
|---|-----|------|---------|
| C1 | 🔴 | `users.controller.ts:39` | `GET /users/:id` uses `ParseArrayPipe` for a number. `GET /users/1` always returns `400 parsable array expected`. |
| C2 | 🔴 | `users.controller.ts:46` | `PUT /users/:updateId` uses `ParseBoolPipe` for a number. It always returns `400 boolean string is expected`, so a user can never be updated. |
| C3 | 🔴 | `users.controller.ts:44,59,74`, `rooms.controller.ts:54,62` | **Several routes have the same address.** The name after `:` does not matter to Nest: `PUT /users/:updateId`, `PUT /users/:resontoreId` and `PUT /users/:userId` are all `PUT /users/<something>`. Only the first one ever runs, so **restore** and **cancel booking** cannot be reached. In rooms, **release** cannot be reached either. |
| C4 | 🔴 | `users.controller.ts:59,61`, `rooms.controller.ts:45,48` | The name in the route and the name in `@Param()` differ: `:resontoreId` / `'restoreId'`, and `:roomsId` / `'roomId'`. The value is `undefined`, so `ParseIntPipe` returns 400. Today this is hidden behind C3 and C5. |
| C5 | 🔴 | `rooms.controller.ts:45` | `:room-type` contains a dash. Express ends the parameter name at the dash, so the real address is `/:room` followed by the text `-type`. `PUT /rooms/1/set-roomType/PREMIUM` returns **404**. Swagger shows it too: `/rooms/{roomsId}/set-roomType/{room}-type`. |
| C6 | 🔴 | `rooms.controller.ts:54-68` | `PUT /rooms/:bookingId` books a room **without a user**. The room becomes `isBooked = true`, but no user is linked to it. Nobody can book it afterwards (409), nobody can cancel it, and it cannot be deleted. The task says a room is booked **by a user**. The release route has the opposite danger: once reachable, it would free a room that still has a guest. |
| C7 | 🟠 | `rooms.controller.ts:55` | `bookRoomRequest` returns a `Room`, but `@HttpCode(NO_CONTENT)` (204) means "no body", so the answer is thrown away. It also returns the entity instead of `RoomResponseDto`. Both disappear with C6. |
| C8 | 🟡 | both controllers | `GET /:id` is typed `... \| null`, but the service throws 404 and never returns `null`. Typos: `cansaleBookingRequest`, `creteRoomDto`. |

## 3. Validation (new)

| # | Sev | File | Problem |
|---|-----|------|---------|
| V1 | 🟠 | `create-room.dto.ts` | No validation at all. `POST /rooms` with `{}` returns **500**. Room number `-5` with price `-1` is **saved** (201). |
| V2 | 🟠 | `update-users.dto.ts` | The fields are optional in TypeScript (`?`), but there is no `@IsOptional()`. Sending only `newName` is rejected with `newPhone must be a valid phone number`. Today this is hidden behind C2. |
| V3 | 🟡 | `main.ts:10` | `ValidationPipe` has no `whitelist: true`, so unknown fields in the body are not removed. Add it only **after** V1, because it also removes every field that has no decorator. |

## 4. Still open from the first review

| # | Sev | File | Problem |
|---|-----|------|---------|
| U18 | 🔴 | `users.service.ts:83` | Deleting a user does **not free the room**. Tested: after the guest was deleted, the room still had `isBooked = true`, so nobody else can book it. |
| U21 | 🟠 | `users.service.ts:83` | `DELETE /users/999` returns **200** although the user does not exist. It should be 404. |
| R2 | 🟠 | `rooms.entity.ts:14` | `decimal` is now used, but without a transformer. `POST /rooms` answers `99.9` (number), while `GET /rooms/1` answers `"99.90"` (**string**). |
| G1 | 🟠 | `utils/db.ts` | The database password is still in the code and on GitHub. A `.env` file exists, but it is empty and nothing reads it. |
| G5 | 🟡 | | No tests. `npm test` ends with an error because it finds no files. |
| U23 | 🟡 | `users.service.ts` | Passwords are saved as plain text. Seen in the database: `Secret123`. |
| S1 | 🟡 | `nest-cli.json` | Swagger (new) opens, but the request schemas are empty (`"properties": {}`), so it does not show which fields to send. |
| U15 | 🟡 | both repositories | `createUser()` and `createRoom()` are also used for updates. `save()` would be clearer. |
| R10 | 🟡 | `rooms.repository.ts:22` | `findFreeRooms()` is not used anywhere. Remove it, or add a route for it. |
| R8 | 🟡 | | No `UpdateRoomDto`: the price and the number of rooms cannot be changed after creation. |
| U14, R4 | 🟡 | | Typos: `entitity`, `alredy`, `alreadsy`, `cannnot`, `nnot`, `is already exists`. Comments to clean up: `//nomer`, `// kolichestvo komnat`, `//304`, `// 32.42`. |

---

## 5. The second AI review: what is true

The other review was compared with the code in this branch. Some names it quotes (`:idForUpdate`) do not exist here, so it probably looked at another version.

| Its claim | Verdict | Details |
|-----------|---------|---------|
| Almost all `@Put` routes in users do not work, because they share one address. Same in rooms. | ✅ **Correct** | C3. It is worse than described: the first route does not work either (C2), so all three fail. |
| Parameter names do not match the route: `@Get(':id')` reads `'roomId'`, `@Put(':idForUpdate')` reads `'updateId'`. | ⚠️ **Right idea, other places** | Those two are correct in this branch. The same mistake exists in the restore and room-type routes (C4). |
| `ParseIntPipe` on the room type, so `"LUX"` always gives 400. | ☑️ **Already fixed** | The code now uses `ParseEnumPipe(RoomsType)`, which is right. The route is still broken for another reason (C5). |
| `deleteUserById` silently does nothing and gives no 404. | ✅ **Correct** | U21. It missed the bigger problem: the room is not freed (U18). |
| `bookRoomRequest` returns a room, but 204 throws the body away. | ✅ **Correct** | C7. It missed the bigger problem: the room is booked without a user (C6). |

It did not mention: C1, C2, C5, C6, V1, V2, U18, R2.

---

## 6. Fixed since the first review

- **Users:** U1–U13, U16, U17, U19, U20, U22, U24
- **Rooms:** R1, R6, R7, R9, R11–R16
- **Modules:** `RoomsModule` and `UsersModule` now have the right `imports`, `providers`, `controllers` and `exports`
- **General:** G4 for `CreateUserDto`, G6

Not changed on purpose:

- **R3:** no `user` field in `Room`, because the task defines the entity fields.
- **R5:** `STANDARD` stays; `STANDART` in the task is a typo.

The four booking rules of the task work through `PUT /users/:userId/:roomId`. A second room for the same user gives 409, and a booked room for another user gives 409.

---

## 7. Suggested order

1. Controllers: C1–C7
2. `deleteUserById`: U18, U21
3. DTO validation: V1, V2, then V3
4. Price and configuration: R2, G1
5. The 🟡 items
