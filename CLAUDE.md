# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

AGENTS.md covers NestJS 12 itself (first-party packages, ESM rules, Vitest). It still describes the starter template in places: there is no `AppController`, `AppService` or `test/` folder here.

## Project

A hotel booking API (NestJS 12, TypeORM 1.x, Postgres), built as a team exercise. The assignment fixes two things:

- **Entity fields.** User: `id, name, email, password, phone, room, active`. Room: `id, number, numberOfRooms, type, pricePerNight, isBooked`. Don't add or remove fields (for example, no inverse `user` on Room); column options may change.
- **Booking rules.** A user can hold at most one room, a room at most one user, and a booked room can't be booked by someone else.

Each module must have a dto, entity, repository, service and mapper. `RoomsType.STANDARD` is intentional, although the assignment spells it `STANDART`.

`PROJECT_REVIEW.md` lists the known open issues by ID (C1, U18, ...) and `PROJECT_FIXES.md` shows the fix for each. Read them before reviewing or changing controllers, and update both when an issue is resolved. The user applies the fixes themselves: when they ask for a demonstration or explanation, put it in the Markdown file or the chat and leave `src/` alone.

## Commands

```bash
npm run start:dev    # needs Postgres on localhost:5432 with a database named ait_lux_hotel
npm run build
npm run lint         # oxlint, type-aware
npm run format       # prettier --write; rewrites files
npm test             # exits with an error while there are no *.spec.ts files
npx vitest run src/modules/users/users.service.spec.ts -t "test name"   # one file, one test
```

Swagger UI is at `/swagger`.

Connection settings are in `src/utils/db.ts`. `synchronize: true` is on, so starting the app alters the tables to match the entities.

## Architecture

Requests go controller → service → repository → TypeORM. Services return response DTOs built by the module's mapper. The `*Repository` classes are injectable wrappers around TypeORM's `Repository`; services don't use TypeORM directly. Mappers live in `dto/` and are providers, because `UsersMapper` injects `RoomsMapper`.

The module dependency is one-way: `UsersModule` imports `RoomsModule`, which exports `RoomsService` and `RoomsMapper`. Rooms must not import anything from Users.

**A booking is stored in two places**, `user.roomId` (unique foreign key, owned by User) and `room.isBooked`, and they have to change together:

- `UsersService.bookRoom` and `cancelBooking` are the entry points. `RoomsService.bookRoom` and `releaseRoom` change only `isBooked` and are helpers for `UsersService`.
- `RoomsRepository.markAsBooked` is a conditional `UPDATE ... WHERE isBooked = false`; its affected-row count decides who wins when two requests race. Don't replace it with read-then-save.
- `UsersService.unlinkRoomAndSave` unlinks the user first and frees the room second. Use it wherever a user loses their room.

Users are soft-deleted through `active`. `findUserById` also returns inactive users (restore needs that); use `getActiveEntityById` everywhere else.

## Conventions and pitfalls

- Entities, repositories, services, mappers, controllers and modules use `export default`. DTOs and enums are named exports, re-exported from `dto/index.ts`.
- The global `ValidationPipe({ transform: true })` converts `@Param()` values to their declared type before the parameter's own pipe runs, so a mismatched pipe (such as `ParseBoolPipe` on a `number`) always returns 400.
- Route parameter names can't contain a dash: Express 5 reads `:room-type` as `:room` followed by the literal `-type`.
- `pg` returns `decimal` columns as strings, so they need a column transformer.
