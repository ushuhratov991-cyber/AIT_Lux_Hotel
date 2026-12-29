# Вход, регистрация и хеширование паролей

Идите сверху вниз. Шаги 1–6 – бэкенд, шаг 7 – фронтенд.

| Обозначение | Значение |
|---|---|
| **Создать** | Файла ещё нет: создайте его по указанному пути |
| **Заменить** | Файл или метод есть: замените его целиком |
| **Изменить** | Поменяйте только указанные строки |

**Как это проверено.** Код запускался в отдельной копии проекта с временной базой Postgres в памяти. Все 35 HTTP-проверок прошли. Фронтенд из `FRONTEND_GUIDE.md` вместе с шагом 7 проходит проверку типов, линтер и сборку, но в браузере я его не прокликивал. Ваши `src/` и база данных не менялись.

## Что получится

| Понятие | Что с ним происходит |
|---|---|
| **Пароль** | **Хешируется** (scrypt) и хранится в базе. Превратить хеш обратно в пароль нельзя |
| **Токен** (JWT) | **Подписывается**, а не хешируется, и в базе не хранится. Подпись доказывает, что токен выдал ваш сервер |

| Маршрут | Что отправить | Ответ |
|---|---|---|
| `POST /auth/register` | `CreateUserDto` | 201, `{ accessToken, expiresIn }` |
| `POST /auth/login` | `email`, `password` | 200, `{ accessToken, expiresIn }` |
| `GET /auth/me` | – | пользователь, которому принадлежит токен |

Всё делает один пакет, `@nestjs/authentication`: хеширует пароли, подписывает токены и проверяет их при каждом запросе. `bcrypt`, `@nestjs/jwt` и Passport не нужны.

Специально не добавлено: refresh-токены, подтверждение email, сброс пароля. Токен действует один день, потом пользователь входит снова.

---

## Шаг 1. Подготовка

**1.1.** Проверьте, что файл `src/modules/users/users.service.ts` на месте. Если его нет, верните его из последнего коммита:

```bash
git restore src/modules/users/users.service.ts
```

**1.2.** Установите пакет. Заодно исправится `package-lock.json`: сейчас он не совпадает с `package.json`, и `npm ci` падает на `dotenv`.

```bash
npm install @nestjs/authentication
```

**1.3.** Создайте секрет:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Вставьте результат в `.env`. В `.env.examples.md` добавьте ту же строку, но без значения:

```dotenv
#AUTH
JWT_SECRET=<the result>
```

**1.4.** `UserRole` был описан в двух одинаковых файлах. Оставляем один: `enum/user-role.enum.ts`. **Изменить** импорт в `users.entity.ts` и `users.service.ts`, иначе проект не соберётся:

```ts
import { UserRole } from './enum/user-role.enum.js';
```

---

## Шаг 2. Настройка

**Создать:**

**`src/utils/auth.ts`**

```ts
import { AuthenticationModule } from '@nestjs/authentication';

export const AuthenticationConfig = AuthenticationModule.forRoot({
  accessToken: {
    key: process.env.JWT_SECRET!,
    ttl: '1d',
  },
  refreshToken: false,
});
```

**Заменить:**

**`src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { DBModule } from './utils/db.js';
import { AuthenticationConfig } from './utils/auth.js';

//modules
import UsersModule from './modules/users/users.module.js';
import RoomsModule from './modules/rooms/rooms.module.js';
import AuthModule from './modules/auth/auth.module.js';
import AiModule from './modules/ai/ai.module.js';

@Module({
  imports: [
    DBModule,
    AuthenticationConfig,
    AuthModule,
    AiModule,
    UsersModule,
    RoomsModule,
  ],
})
export class AppModule {}
```

`AuthModule` появится в шаге 4, до этого импорт будет подчёркнут красным и приложение не запустится. С этого момента **каждый маршрут требует токен**, если над ним нет `@Public()`.

---

## Шаг 3. Хеширование пароля (модуль users)

**`users.module.ts`** – **изменить**: сервис понадобится модулю `AuthModule`.

```ts
  providers: [UsersMapper, UsersRepository, UsersService],
  exports: [UsersService],
```

**`dto/users-mapper.ts`** – **заменить** метод. Маппер получает готовый хеш, поэтому обычный пароль не попадает в entity.

```ts
  mapUserCreateDtoToEntity(
    userSaveDto: CreateUserDto,
    passwordHash: string,
  ): User {
    const entity: User = new User();

    entity.name = userSaveDto.name;
    entity.email = userSaveDto.email;
    entity.password = passwordHash;
    entity.phone = userSaveDto.phone;
    entity.active = true;
    entity.room = null;

    return entity;
  }
```

В этом же файле, в `mapEntityToUsersResponseDto`, добавьте роль. По ней фронтенд решает, показывать ли ссылку Admin:

```ts
    userResponseDto.userType = entity.userType;
```

**`dto/responses/users-response.dto.ts`** – добавьте импорт и поле:

```ts
import { UserRole } from '../../enum/user-role.enum.js';

  userType: UserRole;
```

**`users.service.ts`** – добавьте импорт и один параметр в конструктор:

```ts
import { PasswordHasher } from '@nestjs/authentication';

    private readonly passwordHasher: PasswordHasher,
```

**Заменить** `createUser`:

```ts
  async createUser(usersCreateDto: CreateUserDto): Promise<UserResponseDto> {
    const existing: User | null = await this.repository.findUserByEmail(
      usersCreateDto.email,
    );

    if (existing) {
      throw new EntityCreateException('User', 'email');
    }

    const passwordHash: string = await this.passwordHasher.hash(
      usersCreateDto.password,
    );
    const entitity: User = this.mapper.mapUserCreateDtoToEntity(
      usersCreateDto,
      passwordHash,
    );
    await this.repository.createUser(entitity);

    return this.mapper.mapEntityToUsersResponseDto(entitity);
  }
```

**Заменить** `getActiveEntityById` на эти три метода. Методы `find...` возвращают `null`, а не бросают 404, потому что при неудачном входе ответ должен быть 401:

```ts
  async findActiveUserById(id: number): Promise<User | null> {
    const user: User | null = await this.repository.findUserById(id);

    return user?.active ? user : null;
  }

  async findActiveUserByEmail(email: string): Promise<User | null> {
    const user: User | null = await this.repository.findUserByEmail(email);

    return user?.active ? user : null;
  }

  async getActiveEntityById(id: number): Promise<User> {
    const user: User | null = await this.findActiveUserById(id);

    if (!user) {
      throw new EntityNotFoundException('User', id);
    }

    return user;
  }
```

---

## Шаг 4. Модуль auth

```
src/modules/auth/
├── dto/
│   ├── index.ts
│   ├── requests/login.dto.ts
│   └── responses/access-token.dto.ts
├── guards/                     (step 5)
├── auth.controller.ts
├── auth.module.ts
├── auth.service.ts
└── jwt-auth.provider.ts
```

Entity, репозитория и маппера здесь нет: модуль ничего своего не хранит.

**Создать** все файлы ниже.

**`src/modules/auth/dto/requests/login.dto.ts`**

```ts
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}
```

Правила для пароля здесь не повторяются: они нужны при регистрации, а вход только сравнивает пароль с хешем.

**`src/modules/auth/dto/responses/access-token.dto.ts`**

```ts
export class AccessTokenDto {
  accessToken: string;
  expiresIn: number;
}
```

**`src/modules/auth/dto/index.ts`**

```ts
export { LoginDto } from './requests/login.dto.js';
export { AccessTokenDto } from './responses/access-token.dto.js';
```

Провайдер при каждом запросе с токеном отвечает на вопрос «чей это токен?»:

**`src/modules/auth/jwt-auth.provider.ts`**

```ts
import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';

import User from '../users/users.entity.js';
import UsersService from '../users/users.service.js';

@Injectable()
class JwtAuthProvider extends JwtBearerProvider<User> {
  constructor(
    private readonly usersService: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  // Runs after the signature and expiry are checked. null means 401
  async validate({ sub }: JwtClaims): Promise<User | null> {
    return await this.usersService.findActiveUserById(Number(sub));
  }
}

export default JwtAuthProvider;
```

**`src/modules/auth/auth.service.ts`**

```ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';

import User from '../users/users.entity.js';
import UsersService from '../users/users.service.js';
import { CreateUserDto, UserResponseDto } from '../users/dto/index.js';
import { AccessTokenDto, LoginDto } from './dto/index.js';

@Injectable()
class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
  ) {}

  async register(createUserDto: CreateUserDto): Promise<AccessTokenDto> {
    const user: UserResponseDto =
      await this.usersService.createUser(createUserDto);

    return await this.issueToken(user.id);
  }

  async login({ email, password }: LoginDto): Promise<AccessTokenDto> {
    const user: User | null =
      await this.usersService.findActiveUserByEmail(email);

    // Also runs for an unknown email, so both cases take the same time
    const isPasswordValid: boolean = await this.passwordHasher.verify(
      password,
      user?.password,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return await this.issueToken(user.id);
  }

  private async issueToken(userId: number): Promise<AccessTokenDto> {
    return await this.tokenService.issue(String(userId));
  }
}

export default AuthService;
```

**`src/modules/auth/auth.controller.ts`**

```ts
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';

import AuthService from './auth.service.js';
import User from '../users/users.entity.js';
import UsersService from '../users/users.service.js';
import { CreateUserDto, UserResponseDto } from '../users/dto/index.js';
import { AccessTokenDto, LoginDto } from './dto/index.js';

@Controller('auth')
class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly usersService: UsersService,
  ) {}

  @Public()
  @Post('register')
  async registerRequest(
    @Body() createUserDto: CreateUserDto,
  ): Promise<AccessTokenDto> {
    return await this.service.register(createUserDto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async loginRequest(@Body() loginDto: LoginDto): Promise<AccessTokenDto> {
    return await this.service.login(loginDto);
  }

  @Get('me')
  async getCurrentUserRequest(
    @CurrentUser() user: User,
  ): Promise<UserResponseDto> {
    return await this.usersService.getUserById(user.id);
  }
}

export default AuthController;
```

**`src/modules/auth/auth.module.ts`**

```ts
import { Module } from '@nestjs/common';

import UsersModule from '../users/users.module.js';
import AuthController from './auth.controller.js';
import AuthService from './auth.service.js';
import JwtAuthProvider from './jwt-auth.provider.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthProvider],
})
class AuthModule {}

export default AuthModule;
```

---

## Шаг 5. Кому что разрешено

Вход показывает только, кто этот пользователь. Без этого шага любой вошедший гость сможет удалить другого пользователя или вызвать `PUT /users/1/set-role/ADMIN` и стать админом.

**Создать:**

**`src/modules/auth/guards/admin.guard.ts`**

```ts
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { UserRole } from '../../users/enum/user-role.enum.js';

@Injectable()
class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest();

    return user.userType === UserRole.ADMIN;
  }
}

export default AdminGuard;
```

**`src/modules/auth/guards/self-or-admin.guard.ts`**

```ts
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { UserRole } from '../../users/enum/user-role.enum.js';

// Only for routes where :id or :userId is the id of a user
@Injectable()
class SelfOrAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, params } = context.switchToHttp().getRequest();
    const targetId: number = Number(params.userId ?? params.id);

    return user.id === targetId || user.userType === UserRole.ADMIN;
  }
}

export default SelfOrAdminGuard;
```

Поставьте над каждым маршрутом один декоратор:

| Контроллер | Маршрут | Декоратор |
|---|---|---|
| rooms | `GET /rooms`, `GET /rooms/:id` | `@Public()` |
| rooms | `POST /rooms`, `PUT :id/type/:roomType`, `DELETE :id` | `@UseGuards(AdminGuard)` |
| ai | `POST /ai/chatAi` | `@Public()` |
| users | `GET /users`, `PUT :id/restore`, `PUT :userId/set-role/:role` | `@UseGuards(AdminGuard)` |
| users | `GET :id`, `PUT :id`, `DELETE :id`, `PUT cancel/:userId`, `PUT :userId/:roomId` | `@UseGuards(SelfOrAdminGuard)` |
| users | `POST /users` | **Удалите маршрут**: его заменяет `POST /auth/register`. Затем уберите лишние импорты |

Импорты (в каждый контроллер – только те, что он использует):

```ts
import { UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import AdminGuard from '../auth/guards/admin.guard.js';
import SelfOrAdminGuard from '../auth/guards/self-or-admin.guard.js';
```

**`src/utils/swagger.ts`** – **изменить**: появится кнопка **Authorize**. Добавьте две строки перед `.build()`:

```ts
  .addBearerAuth()
  .addSecurityRequirements('bearer')
```

---

## Шаг 6. Проверка бэкенда

```bash
npm run lint
npm run build
npm run start:dev
```

В Swagger (`http://localhost:3000/swagger`) скопируйте `accessToken` из ответа и вставьте его в **Authorize**.

| № | Действие | Результат |
|---|---|---|
| 1 | Зарегистрироваться | 201 и токен; в базе пароль начинается с `$scrypt$` |
| 2 | Зарегистрировать тот же email ещё раз | 409 |
| 3 | Войти с неверным паролем, затем с неизвестным email | Оба раза 401 с одинаковым текстом |
| 4 | `GET /auth/me` без токена, затем с токеном | 401, затем 200; пароля в ответе нет |
| 5 | `GET /rooms` без токена | 200 |
| 6 | Как клиент: `POST /rooms` или `PUT /users/<ваш id>/set-role/ADMIN` | 403 |
| 7 | Как клиент: забронировать номер себе, затем другому пользователю | 200, затем 403 |
| 8 | Удалить себя и использовать старый токен | 401 |

**Первый админ.** Через API создать его нельзя. Сделайте это один раз в базе:

```sql
UPDATE "user" SET user_type = 'ADMIN' WHERE email = 'your@email.com';
```

**Старые пользователи.** У тех, кто создан до этих изменений, пароль лежит в базе обычным текстом, поэтому войти они не смогут (401). Зарегистрируйте их заново с другим email или сначала удалите старых тестовых пользователей из базы.

---

## Шаг 7. Фронтенд

Эти файлы заменяют соответствующие части `FRONTEND_GUIDE.md`. Всё, что здесь не указано, остаётся как там.

### 7.1. Сейчас: дополнить шаги 2–4 из `FRONTEND_GUIDE.md`

**Создать:**

**`src/utils/tokenStorage.ts`**

```ts
const TOKEN_KEY = "accessToken";

export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY);

export const saveToken = (token: string): void =>
  localStorage.setItem(TOKEN_KEY, token);

export const removeToken = (): void => localStorage.removeItem(TOKEN_KEY);
```

**`src/utils/apiClient.ts`** – **заменить** всё, что выше `getErrorMessage`:

```ts
import axios from "axios";

import { getToken } from "./tokenStorage";

export const apiClient = axios.create({ baseURL: "/api" });

// Adds the token to every request
apiClient.interceptors.request.use((config) => {
  const token = getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});
```

**Создать:**

**`src/features/auth/auth.types.ts`**

```ts
export interface LoginData {
  email: string;
  password: string;
}

export interface AccessToken {
  accessToken: string;
  expiresIn: number;
}
```

**`src/features/auth/auth.service.ts`**

```ts
import { apiClient } from "../../utils/apiClient";
import { type CreateUserData, type User } from "../users/users.types";
import { type AccessToken, type LoginData } from "./auth.types";

export const register = async (data: CreateUserData): Promise<AccessToken> => {
  const response = await apiClient.post<AccessToken>("/auth/register", data);
  return response.data;
};

export const login = async (data: LoginData): Promise<AccessToken> => {
  const response = await apiClient.post<AccessToken>("/auth/login", data);
  return response.data;
};

export const getMe = async (): Promise<User> => {
  const response = await apiClient.get<User>("/auth/me");
  return response.data;
};
```

**Изменить:**

| Файл | Что сделать |
|---|---|
| `src/features/users/users.types.ts` | Добавить `userType: UserRole;` в `User` |
| `src/features/users/users.service.ts` | Удалить `createUser` и импорт `CreateUserData`: маршрута `POST /users` больше нет |

### 7.2. Шаг 6 из `FRONTEND_GUIDE.md` (строка 515): вместо него эти два файла

**`src/context/useCurrentUser.ts`**

```ts
import { createContext, useContext } from "react";
import { type User } from "../features/users/users.types";

export interface CurrentUserContextValue {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User) => void;
  signIn: (accessToken: string) => Promise<void>;
  signOut: () => void;
}

export const CurrentUserContext = createContext<CurrentUserContextValue | null>(
  null,
);

export const useCurrentUser = (): CurrentUserContextValue => {
  const context = useContext(CurrentUserContext);

  if (!context) {
    throw new Error("useCurrentUser must be used inside CurrentUserProvider");
  }

  return context;
};
```

**`src/context/CurrentUserContext.tsx`**

```tsx
import { useEffect, useState, type ReactNode } from "react";
import { isAxiosError } from "axios";

import { type User } from "../features/users/users.types";
import { getMe } from "../features/auth/auth.service";
import { getToken, removeToken, saveToken } from "../utils/tokenStorage";
import { CurrentUserContext } from "./useCurrentUser";

function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(() => getToken() !== null);

  // After F5: load the user again with the saved token
  useEffect(() => {
    if (!getToken()) {
      return;
    }

    getMe()
      .then(setUser)
      .catch((error: unknown) => {
        // The token has expired or the user was deleted
        if (isAxiosError(error) && error.response?.status === 401) {
          removeToken();
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  const signIn = async (accessToken: string) => {
    saveToken(accessToken);
    setUser(await getMe());
  };

  const signOut = () => {
    removeToken();
    setUser(null);
  };

  return (
    <CurrentUserContext value={{ user, isLoading, setUser, signIn, signOut }}>
      {children}
    </CurrentUserContext>
  );
}

export default CurrentUserProvider;
```

| Функция | Когда вызывать |
|---|---|
| `signIn(accessToken)` | После входа и регистрации |
| `signOut()` | При выходе и после удаления профиля |
| `setUser(user)` | Данные пользователя изменились: бронь, отмена, редактирование профиля |

### 7.3. Шаг 7 из `FRONTEND_GUIDE.md`: `Header.tsx`

**Изменить** ссылку Admin и блок с `user`:

```tsx
        {user?.userType === "ADMIN" && (
          <StyledNavLink to="/admin">Admin</StyledNavLink>
        )}
        {user ? (
          <StyledNavLink to="/profile">{user.name}</StyledNavLink>
        ) : (
          <StyledNavLink to="/login">Login</StyledNavLink>
        )}
```

### 7.4. Шаг 10 из `FRONTEND_GUIDE.md`: вход, регистрация, профиль

**Создать:**

**`src/pages/profile/Login.tsx`**

```tsx
import { useState, type ChangeEvent, type SubmitEvent } from "react";
import { Link, Navigate } from "react-router";

import Button from "../../components/common/Button/Button";
import Input from "../../components/common/Input/Input";
import { useCurrentUser } from "../../context/useCurrentUser";
import { login } from "../../features/auth/auth.service";
import { getErrorMessage } from "../../utils/apiClient";
import { Form } from "./styles";

function Login() {
  const { user, signIn } = useCurrentUser();
  const [values, setValues] = useState({ email: "", password: "" });
  const [serverError, setServerError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (user) return <Navigate to="/profile" replace />;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValues({ ...values, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    setIsLoading(true);
    setServerError("");
    try {
      const { accessToken } = await login(values);
      await signIn(accessToken);
    } catch (error) {
      setServerError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <h1>Login</h1>
      <Form onSubmit={handleSubmit} noValidate>
        <Input
          id="email"
          name="email"
          type="email"
          label="Email"
          placeholder="john@example.com"
          value={values.email}
          onChange={handleChange}
        />
        <Input
          id="password"
          name="password"
          type="password"
          label="Password"
          placeholder="Password"
          value={values.password}
          onChange={handleChange}
        />
        <Button name="Login" type="submit" disabled={isLoading} />
        {serverError && <p role="alert">{serverError}</p>}
      </Form>
      <p>
        No account yet? <Link to="/register">Register</Link>
      </p>
    </>
  );
}

export default Login;
```

**`Register.tsx`** – **изменить** три места:

```tsx
import { register } from "../../features/auth/auth.service"; // instead of createUser

const { user, signIn } = useCurrentUser();

// instead of setUser(await createUser(values));
const { accessToken } = await register(values);
await signIn(accessToken);
```

**`Profile.tsx`** – **изменить** четыре места:

```tsx
const { user, isLoading, signOut } = useCurrentUser();

if (!user) return <Navigate to="/login" replace />;

// in handleDelete, instead of setUser(null);
signOut();

// above the "Delete profile" button
<Button name="Logout" onClick={signOut} />
```

**`App.tsx`** – импортируйте `Login` и добавьте маршрут:

```tsx
<Route path="/login" element={<Login />} />
```

Шаг 12 заменяет `App.tsx` целиком, поэтому там импорт `Login` и маршрут нужно добавить ещё раз.

### 7.5. Шаг 12 из `FRONTEND_GUIDE.md`

**`src/pages/admin/Admin.tsx`**

```tsx
import { Navigate } from "react-router";

import Spinner from "../../components/common/Spinner/Spinner";
import { useCurrentUser } from "../../context/useCurrentUser";
import AdminRooms from "./AdminRooms";
import AdminUsers from "./AdminUsers";

function Admin() {
  const { user, isLoading } = useCurrentUser();

  if (isLoading) return <Spinner />;
  if (user?.userType !== "ADMIN") return <Navigate to="/" replace />;

  return (
    <>
      <h1>Admin</h1>
      <AdminRooms />
      <AdminUsers />
    </>
  );
}

export default Admin;
```

Это только скрывает страницу. Настоящая защита – `AdminGuard` на бэкенде.
