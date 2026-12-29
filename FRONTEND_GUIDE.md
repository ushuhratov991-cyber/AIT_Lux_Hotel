# AIT Lux Hotel: фронтенд по шагам

Идите сверху вниз: каждый шаг использует файлы из предыдущих. После каждого шага выполняйте `npx tsc -b`. Ошибок быть не должно.

| Обозначение | Значение |
|---|---|
| **Создать** | Файла ещё нет: создайте его по указанному пути |
| **Заменить** | Файл есть: замените всё содержимое |
| **Изменить** | Поменяйте только указанные строки |

## Что уже готово

| Где | Что |
|---|---|
| Фронтенд | `Button`, `Input`, `GlobalStyles`, `axios`, Emotion |
| Бэкенд | Порядок маршрутов в `users.controller.ts` и удаление номера в `rooms.service.ts` уже исправлены |

## План

| Шаг | Что появится | Что проверить в браузере |
|---|---|---|
| 1 | Настройка проекта | `http://localhost:5173/api/rooms` показывает JSON |
| 2 | Общие функции | – |
| 3 | Типы данных | – |
| 4 | Запросы к бэкенду | – |
| 5 | Компоненты `Select`, `Spinner`, `Modal` | – |
| 6 | Текущий пользователь | – |
| 7 | Header, Footer, маршруты | Видны меню и подвал |
| 8 | Список номеров и фильтры | `/rooms` |
| 9 | Страница номера и бронирование | `/rooms/1` |
| 10 | Регистрация и профиль | `/register`, `/profile` |
| 11 | AI-чат и главная | `/` |
| 12 | Админка | `/admin` |
| 13 | Фото и дизайн из Figma | Внешний вид |
| 14 | Финальная проверка | Весь путь гостя |

---

## Шаг 1. Настройка проекта

В терминале, в папке фронтенда:

```bash
npm install react-router
npm uninstall uuid
```

| Файл | Действие | Зачем |
|---|---|---|
| `src/styles/GlobalStyles.tsx` | **Изменить** `color-scheme: light, dark;` на `color-scheme: light;` | Запятая здесь недопустима, а фон у нас всегда белый |
| `index.html` | **Изменить** `<title>` на `AIT Lux Hotel` | Название вкладки |
| `vite.config.ts` | **Заменить** | Прокси: браузер обращается к `/api`, Vite передаёт запрос бэкенду. CORS не нужен |

**`vite.config.ts`**

```ts
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // /api/rooms -> http://localhost:3000/rooms
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
```

**Проверка:** запустите бэкенд (`npm run start:dev`), затем фронтенд (`npm run dev`) и откройте `http://localhost:5173/api/rooms`.

---

## Шаг 2. Общие функции

**Создать** папку `src/utils`.

| Файл | Зачем |
|---|---|
| `apiClient.ts` | Один настроенный axios и понятный текст ошибки |
| `formatPrice.ts` | Одинаковый вид цены. Бэкенд валюту не указывает, здесь выбран евро: при необходимости замените `EUR` |

**`src/utils/apiClient.ts`**

```ts
import axios from "axios";

export const apiClient = axios.create({ baseURL: "/api" });

// NestJS returns message as a string or, for validation errors, as an array
export const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(". ");
    }
    if (typeof message === "string") {
      return message;
    }
    return "Server is not available. Please try again later";
  }

  return "Something went wrong";
};
```

**`src/utils/formatPrice.ts`**

```ts
export const formatPrice = (price: number): string =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" }).format(
    price,
  );
```

---

## Шаг 3. Типы данных

Типы повторяют DTO бэкенда. `enum` не используем: в `tsconfig.app.json` включён `erasableSyntaxOnly`, который его запрещает. Вместо него массив `as const`.

**`src/features/rooms/rooms.types.ts`**

```ts
export const ROOM_TYPES = ["STANDARD", "PREMIUM", "LUX"] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export interface Room {
  id: number;
  number: number;
  numberOfRooms: number;
  type: RoomType;
  pricePerNight: number;
  isBooked: boolean;
}

export interface CreateRoomData {
  number: number;
  numberOfRooms: number;
  type: RoomType;
  pricePerNight: number;
}
```

**`src/features/users/users.types.ts`**

```ts
import { type Room } from "../rooms/rooms.types";

export const USER_ROLES = ["CLIENT", "ADMIN"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  room: Room | null;
  active: boolean;
}

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  phone: string;
}

export interface UpdateUserData {
  newName?: string;
  newPhone?: string;
}
```

---

## Шаг 4. Запросы к бэкенду

Одна функция = один маршрут контроллера. Компоненты не вызывают axios сами.

| Файл | Контроллер на бэкенде |
|---|---|
| `rooms.service.ts` | `rooms.controller.ts` |
| `users.service.ts` | `users.controller.ts` |
| `booking.service.ts` | `users.controller.ts` (бронь и отмена) |

**`src/features/rooms/rooms.service.ts`**

```ts
import { apiClient } from "../../utils/apiClient";
import { type CreateRoomData, type Room, type RoomType } from "./rooms.types";

export const getRooms = async (): Promise<Room[]> => {
  const response = await apiClient.get<Room[]>("/rooms");
  return response.data;
};

export const getRoomById = async (id: number): Promise<Room> => {
  const response = await apiClient.get<Room>(`/rooms/${id}`);
  return response.data;
};

export const createRoom = async (data: CreateRoomData): Promise<Room> => {
  const response = await apiClient.post<Room>("/rooms", data);
  return response.data;
};

export const setRoomType = async (
  id: number,
  type: RoomType,
): Promise<void> => {
  await apiClient.put(`/rooms/${id}/type/${type}`);
};

export const deleteRoom = async (id: number): Promise<void> => {
  await apiClient.delete(`/rooms/${id}`);
};
```

**`src/features/users/users.service.ts`**

```ts
import { apiClient } from "../../utils/apiClient";
import {
  type CreateUserData,
  type UpdateUserData,
  type User,
  type UserRole,
} from "./users.types";

export const createUser = async (data: CreateUserData): Promise<User> => {
  const response = await apiClient.post<User>("/users", data);
  return response.data;
};

export const getUsers = async (): Promise<User[]> => {
  const response = await apiClient.get<User[]>("/users");
  return response.data;
};

export const getUserById = async (id: number): Promise<User> => {
  const response = await apiClient.get<User>(`/users/${id}`);
  return response.data;
};

export const updateUser = async (
  id: number,
  data: UpdateUserData,
): Promise<User> => {
  const response = await apiClient.put<User>(`/users/${id}`, data);
  return response.data;
};

export const deleteUser = async (id: number): Promise<void> => {
  await apiClient.delete(`/users/${id}`);
};

export const restoreUser = async (id: number): Promise<User> => {
  const response = await apiClient.put<User>(`/users/${id}/restore`);
  return response.data;
};

export const setUserRole = async (
  id: number,
  role: UserRole,
): Promise<void> => {
  await apiClient.put(`/users/${id}/set-role/${role}`);
};
```

**`src/features/booking/booking.service.ts`**

```ts
import { apiClient } from "../../utils/apiClient";
import { type User } from "../users/users.types";

export const bookRoom = async (
  userId: number,
  roomId: number,
): Promise<User> => {
  const response = await apiClient.put<User>(`/users/${userId}/${roomId}`);
  return response.data;
};

export const cancelBooking = async (userId: number): Promise<User> => {
  const response = await apiClient.put<User>(`/users/cancel/${userId}`);
  return response.data;
};
```

---

## Шаг 5. Как создать новый компонент

Порядок всегда один, как в ваших `Button` и `Input`. Разберём на `Select`: он нужен для фильтров и админки.

| № | Действие | Файл |
|---|---|---|
| 1 | Создать папку с именем компонента | `src/components/common/Select/` |
| 2 | Описать, что компонент получает (props) | `types.ts` |
| 3 | Описать внешний вид | `styles.ts` |
| 4 | Соединить всё в компоненте | `Select.tsx` |
| 5 | Импортировать и использовать | любая страница |

**1–2. Папка и типы.** Что меняется от места к месту, то и становится props.

**`src/components/common/Select/types.ts`**

```ts
import { type ChangeEvent } from "react";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  id: string;
  name: string;
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}
```

**3. Стили.**

**`src/components/common/Select/styles.ts`**

```ts
import styled from "@emotion/styled";

export const SelectWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

export const Label = styled.label`
  font-size: 17px;
  color: hsl(0, 0%, 44%);
`;

export const SelectComponent = styled.select`
  width: 100%;
  height: 50px;
  padding: 0 12px;
  border: 1px solid #3f3f3f;
  border-radius: 4px;
  background-color: white;
  font-size: 17px;
`;
```

**4. Компонент.** `value` и `onChange` приходят снаружи: значение хранит страница, а не `Select`.

**`src/components/common/Select/Select.tsx`**

```tsx
import { type SelectProps } from "./types";
import { Label, SelectComponent, SelectWrapper } from "./styles";

function Select({ id, name, label, value, options, onChange }: SelectProps) {
  return (
    <SelectWrapper>
      <Label htmlFor={id}>{label}</Label>
      <SelectComponent id={id} name={name} value={value} onChange={onChange}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectComponent>
    </SelectWrapper>
  );
}

export default Select;
```

**5. Использование** (пример, никуда вставлять не нужно):

```tsx
const [type, setType] = useState("LUX");

<Select
  id="type"
  name="type"
  label="Type"
  value={type}
  options={[
    { value: "STANDARD", label: "Standard" },
    { value: "LUX", label: "Lux" },
  ]}
  onChange={(event) => setType(event.target.value)}
/>
```

### Spinner

У него нет props, поэтому `types.ts` не нужен.

**`src/components/common/Spinner/styles.ts`**

```ts
import styled from "@emotion/styled";
import { keyframes } from "@emotion/react";

const spin = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

export const SpinnerComponent = styled.div`
  width: 48px;
  height: 48px;
  margin: 40px auto;
  border: 5px solid var(--accent-bg);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: ${spin} 1s linear infinite;
`;
```

**`src/components/common/Spinner/Spinner.tsx`**

```tsx
import { SpinnerComponent } from "./styles";

function Spinner() {
  return <SpinnerComponent role="status" aria-label="Loading" />;
}

export default Spinner;
```

### Modal

`children` – это всё, что стоит между `<Modal>` и `</Modal>`.

**`src/components/common/Modal/types.ts`**

```ts
import { type ReactNode } from "react";

export interface ModalProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
}
```

**`src/components/common/Modal/styles.ts`**

```ts
import styled from "@emotion/styled";

export const Overlay = styled.div`
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background-color: rgba(0, 0, 0, 0.5);
`;

export const ModalWindow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 440px;
  padding: 24px;
  border-radius: 8px;
  background-color: white;
`;
```

**`src/components/common/Modal/Modal.tsx`**

```tsx
import { type ModalProps } from "./types";
import { ModalWindow, Overlay } from "./styles";
import Button from "../Button/Button";

function Modal({ title, children, onClose }: ModalProps) {
  return (
    <Overlay>
      <ModalWindow role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
        <Button name="Close" onClick={onClose} />
      </ModalWindow>
    </Overlay>
  );
}

export default Modal;
```

---

## Шаг 6. Текущий пользователь

На бэкенде нет входа (login), поэтому запоминаем `id` пользователя в `localStorage`. После F5 загружаем его снова.

| Файл | Зачем |
|---|---|
| `useCurrentUser.ts` | Контекст и хук для чтения |
| `CurrentUserContext.tsx` | Компонент, который хранит пользователя |

Файлов два, потому что ESLint в этом проекте требует, чтобы файл с компонентом экспортировал только компоненты.

**`src/context/useCurrentUser.ts`**

```ts
import { createContext, useContext } from "react";
import { type User } from "../features/users/users.types";

export interface CurrentUserContextValue {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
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
import { getUserById } from "../features/users/users.service";
import { CurrentUserContext } from "./useCurrentUser";

const STORAGE_KEY = "currentUserId";

function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(
    () => localStorage.getItem(STORAGE_KEY) !== null,
  );

  // After F5: read the saved id and load the user again
  useEffect(() => {
    const savedId = localStorage.getItem(STORAGE_KEY);

    if (!savedId) {
      return;
    }

    getUserById(Number(savedId))
      .then(setUserState)
      .catch((error: unknown) => {
        // Forget the id only if this user no longer exists
        if (isAxiosError(error) && error.response?.status === 404) {
          localStorage.removeItem(STORAGE_KEY);
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  const setUser = (newUser: User | null) => {
    if (newUser) {
      localStorage.setItem(STORAGE_KEY, String(newUser.id));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    setUserState(newUser);
  };

  return (
    <CurrentUserContext value={{ user, isLoading, setUser }}>
      {children}
    </CurrentUserContext>
  );
}

export default CurrentUserProvider;
```

---

## Шаг 7. Каркас и маршруты

**Создать** Header, Footer и Layout. На место `<Outlet />` роутер подставляет текущую страницу.

**`src/components/layout/Header/styles.ts`**

```ts
import styled from "@emotion/styled";
import { NavLink } from "react-router";

export const HeaderComponent = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 40px;
  border-bottom: 1px solid var(--border);
`;

export const Nav = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
`;

export const StyledNavLink = styled(NavLink)`
  color: var(--text);
  text-decoration: none;

  &.active {
    color: var(--accent);
  }
`;
```

**`src/components/layout/Header/Header.tsx`**

```tsx
import { useCurrentUser } from "../../../context/useCurrentUser";
import { HeaderComponent, Nav, StyledNavLink } from "./styles";

function Header() {
  const { user } = useCurrentUser();

  return (
    <HeaderComponent>
      <strong>AIT Lux Hotel</strong>
      <Nav>
        <StyledNavLink to="/">Home</StyledNavLink>
        <StyledNavLink to="/rooms">Rooms</StyledNavLink>
        <StyledNavLink to="/admin">Admin</StyledNavLink>
        {user ? (
          <StyledNavLink to="/profile">{user.name}</StyledNavLink>
        ) : (
          <StyledNavLink to="/register">Register</StyledNavLink>
        )}
      </Nav>
    </HeaderComponent>
  );
}

export default Header;
```

**`src/components/layout/Footer/styles.ts`**

```ts
import styled from "@emotion/styled";

export const FooterComponent = styled.footer`
  padding: 24px 40px;
  border-top: 1px solid var(--border);
  text-align: center;
`;
```

**`src/components/layout/Footer/Footer.tsx`**

```tsx
import { FooterComponent } from "./styles";

function Footer() {
  return <FooterComponent>AIT Lux Hotel</FooterComponent>;
}

export default Footer;
```

**`src/components/layout/Layout/styles.ts`**

```ts
import styled from "@emotion/styled";

export const Main = styled.main`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 24px;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 40px 20px;
`;
```

**`src/components/layout/Layout/Layout.tsx`**

```tsx
import { Outlet } from "react-router";

import Header from "../Header/Header";
import Footer from "../Footer/Footer";
import { Main } from "./styles";

function Layout() {
  return (
    <>
      <Header />
      <Main>
        <Outlet />
      </Main>
      <Footer />
    </>
  );
}

export default Layout;
```

**Заменить** `main.tsx`:

**`src/main.tsx`**

```tsx
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import App from "./App";
import CurrentUserProvider from "./context/CurrentUserContext";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <CurrentUserProvider>
      <App />
    </CurrentUserProvider>
  </BrowserRouter>,
);
```

**Заменить** `App.tsx`. Это начальная версия, страницы добавим в следующих шагах:

**`src/App.tsx`**

```tsx
import { Route, Routes } from "react-router";

import GlobalStyles from "./styles/GlobalStyles";
import Layout from "./components/layout/Layout/Layout";

function App() {
  return (
    <>
      <GlobalStyles />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<h1>Welcome to AIT Lux Hotel</h1>} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
```

**Как добавлять страницу:** импорт вверху `App.tsx` и одна строка `<Route>` перед `path="*"`. Готовый `App.tsx` есть в шаге 12.

---

## Шаг 8. Список номеров

Путь данных: `RoomList` → `useRooms` → `rooms.service.ts` → `apiClient.ts` → бэкенд.

**Хук.** Хранит данные, загрузку и ошибку:

**`src/features/rooms/hooks/useRooms.ts`**

```ts
import { useEffect, useState } from "react";

import { getErrorMessage } from "../../../utils/apiClient";
import { getRooms } from "../rooms.service";
import { type Room } from "../rooms.types";

export const useRooms = () => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    getRooms()
      .then((data) => {
        setRooms(data);
        setError("");
      })
      .catch((err: unknown) => setError(getErrorMessage(err)))
      .finally(() => setIsLoading(false));
  }, [reloadCount]);

  // Changing reloadCount starts useEffect again
  const reload = () => setReloadCount((count) => count + 1);

  return { rooms, isLoading, error, reload };
};
```

**Карточка номера:**

**`src/features/rooms/components/RoomCard/types.ts`**

```ts
import { type Room } from "../../rooms.types";

export interface RoomCardProps {
  room: Room;
}
```

**`src/features/rooms/components/RoomCard/styles.ts`**

```ts
import styled from "@emotion/styled";
import { Link } from "react-router";

export const RoomGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 24px;
`;

export const Card = styled.article`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: var(--shadow);
`;

export const Status = styled.span<{ $isBooked: boolean }>`
  color: ${({ $isBooked }) => ($isBooked ? "var(--delete-btn)" : "green")};
`;

export const DetailsLink = styled(Link)`
  color: var(--accent);
`;
```

**`src/features/rooms/components/RoomCard/RoomCard.tsx`**

```tsx
import { formatPrice } from "../../../../utils/formatPrice";
import { type RoomCardProps } from "./types";
import { Card, DetailsLink, Status } from "./styles";

function RoomCard({ room }: RoomCardProps) {
  return (
    <Card>
      <h3>
        {room.type}, room {room.number}
      </h3>
      <p>Rooms: {room.numberOfRooms}</p>
      <p>{formatPrice(room.pricePerNight)} per night</p>
      <Status $isBooked={room.isBooked}>
        {room.isBooked ? "Booked" : "Available"}
      </Status>
      <DetailsLink to={`/rooms/${room.id}`}>Details</DetailsLink>
    </Card>
  );
}

export default RoomCard;
```

**Фильтры.** На бэкенде фильтров нет, поэтому фильтруем уже загруженный список:

**`src/features/rooms/components/RoomFilters/types.ts`**

```ts
import { type RoomType } from "../../rooms.types";

export interface RoomFiltersValue {
  type: RoomType | "";
  maxPrice: string;
  onlyFree: boolean;
}

export interface RoomFiltersProps {
  value: RoomFiltersValue;
  onChange: (value: RoomFiltersValue) => void;
}
```

**`src/features/rooms/components/RoomFilters/styles.ts`**

```ts
import styled from "@emotion/styled";

export const FiltersWrapper = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  align-items: end;
  gap: 16px;
`;

export const CheckboxLabel = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 50px;
`;
```

**`src/features/rooms/components/RoomFilters/RoomFilters.tsx`**

```tsx
import Input from "../../../../components/common/Input/Input";
import Select from "../../../../components/common/Select/Select";
import { ROOM_TYPES, type RoomType } from "../../rooms.types";
import { type RoomFiltersProps } from "./types";
import { CheckboxLabel, FiltersWrapper } from "./styles";

const typeOptions = [
  { value: "", label: "All types" },
  ...ROOM_TYPES.map((type) => ({ value: type, label: type })),
];

function RoomFilters({ value, onChange }: RoomFiltersProps) {
  return (
    <FiltersWrapper>
      <Select
        id="filter-type"
        name="type"
        label="Type"
        value={value.type}
        options={typeOptions}
        onChange={(event) =>
          onChange({ ...value, type: event.target.value as RoomType | "" })
        }
      />
      <Input
        id="filter-price"
        name="maxPrice"
        type="number"
        label="Max price"
        placeholder="1500"
        value={value.maxPrice}
        onChange={(event) =>
          onChange({ ...value, maxPrice: event.target.value })
        }
      />
      <CheckboxLabel>
        <input
          type="checkbox"
          checked={value.onlyFree}
          onChange={(event) =>
            onChange({ ...value, onlyFree: event.target.checked })
          }
        />
        Only available
      </CheckboxLabel>
    </FiltersWrapper>
  );
}

export default RoomFilters;
```

**Страница:**

**`src/pages/rooms/RoomList.tsx`**

```tsx
import { useState } from "react";

import Spinner from "../../components/common/Spinner/Spinner";
import RoomCard from "../../features/rooms/components/RoomCard/RoomCard";
import { RoomGrid } from "../../features/rooms/components/RoomCard/styles";
import RoomFilters from "../../features/rooms/components/RoomFilters/RoomFilters";
import { type RoomFiltersValue } from "../../features/rooms/components/RoomFilters/types";
import { useRooms } from "../../features/rooms/hooks/useRooms";

function RoomList() {
  const { rooms, isLoading, error } = useRooms();
  const [filters, setFilters] = useState<RoomFiltersValue>({
    type: "",
    maxPrice: "",
    onlyFree: false,
  });

  const filteredRooms = rooms.filter(
    (room) =>
      (!filters.type || room.type === filters.type) &&
      (!filters.maxPrice || room.pricePerNight <= Number(filters.maxPrice)) &&
      (!filters.onlyFree || !room.isBooked),
  );

  if (isLoading) return <Spinner />;
  if (error) return <p role="alert">{error}</p>;

  return (
    <>
      <h1>Rooms</h1>
      <RoomFilters value={filters} onChange={setFilters} />
      {filteredRooms.length === 0 && <p>No rooms found</p>}
      <RoomGrid>
        {filteredRooms.map((room) => (
          <RoomCard key={room.id} room={room} />
        ))}
      </RoomGrid>
    </>
  );
}

export default RoomList;
```

**Изменить** `App.tsx`:

```tsx
import RoomList from "./pages/rooms/RoomList";

<Route path="/rooms" element={<RoomList />} />
```

**Проверка:** откройте `/rooms`. Если пусто, создайте номер через `http://localhost:3000/swagger`.

---

## Шаг 9. Страница номера и бронирование

**`src/features/rooms/hooks/useRoom.ts`**

```ts
import { useEffect, useState } from "react";

import { getErrorMessage } from "../../../utils/apiClient";
import { getRoomById } from "../rooms.service";
import { type Room } from "../rooms.types";

export const useRoom = (id: number) => {
  const [room, setRoom] = useState<Room | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getRoomById(id)
      .then(setRoom)
      .catch((err: unknown) => setError(getErrorMessage(err)))
      .finally(() => setIsLoading(false));
  }, [id]);

  return { room, isLoading, error };
};
```

Отмена понадобится в профиле, создаём оба хука сразу:

**`src/features/booking/hooks/useBookRoom.ts`**

```ts
import { useState } from "react";

import { useCurrentUser } from "../../../context/useCurrentUser";
import { getErrorMessage } from "../../../utils/apiClient";
import { bookRoom } from "../booking.service";

export const useBookRoom = () => {
  const { user, setUser } = useCurrentUser();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // Returns true if the room was booked
  const book = async (roomId: number): Promise<boolean> => {
    if (!user) return false;

    setIsLoading(true);
    setError("");

    try {
      setUser(await bookRoom(user.id, roomId));
      return true;
    } catch (err) {
      setError(getErrorMessage(err));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  return { book, isLoading, error };
};
```

**`src/features/booking/hooks/useCancelBooking.ts`**

```ts
import { useState } from "react";

import { useCurrentUser } from "../../../context/useCurrentUser";
import { getErrorMessage } from "../../../utils/apiClient";
import { cancelBooking } from "../booking.service";

export const useCancelBooking = () => {
  const { user, setUser } = useCurrentUser();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const cancel = async (): Promise<void> => {
    if (!user) return;

    setIsLoading(true);
    setError("");

    try {
      setUser(await cancelBooking(user.id));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return { cancel, isLoading, error };
};
```

**`src/pages/rooms/RoomDetails.tsx`**

```tsx
import { Link, useNavigate, useParams } from "react-router";

import Button from "../../components/common/Button/Button";
import Spinner from "../../components/common/Spinner/Spinner";
import { useCurrentUser } from "../../context/useCurrentUser";
import { useBookRoom } from "../../features/booking/hooks/useBookRoom";
import { useRoom } from "../../features/rooms/hooks/useRoom";
import { formatPrice } from "../../utils/formatPrice";

function RoomDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const { room, isLoading, error } = useRoom(Number(id));
  const { book, isLoading: isBooking, error: bookingError } = useBookRoom();

  if (isLoading) return <Spinner />;
  if (error || !room) return <p role="alert">{error}</p>;

  const handleBook = async () => {
    if (await book(room.id)) {
      navigate("/profile");
    }
  };

  return (
    <>
      <h1>
        {room.type}, room {room.number}
      </h1>
      <p>Rooms: {room.numberOfRooms}</p>
      <p>{formatPrice(room.pricePerNight)} per night</p>

      {!user && (
        <p>
          <Link to="/register">Register</Link> to book this room
        </p>
      )}
      {user?.room && <p>You already have a booked room</p>}

      <Button
        name={room.isBooked ? "Booked" : "Book"}
        disabled={!user || !!user.room || room.isBooked || isBooking}
        onClick={handleBook}
      />
      {bookingError && <p role="alert">{bookingError}</p>}
    </>
  );
}

export default RoomDetails;
```

**Изменить** `App.tsx`:

```tsx
import RoomDetails from "./pages/rooms/RoomDetails";

<Route path="/rooms/:id" element={<RoomDetails />} />
```

**Проверка:** на `/rooms/1` кнопка неактивна и есть ссылка на регистрацию. Это правильно: пользователя ещё нет.

---

## Шаг 10. Регистрация и профиль

**Проверка полей.** Правила для имени, пароля и телефона те же, что в `CreateUserDto`:

**`src/features/users/users.validation.ts`**

```ts
import { type CreateUserData } from "./users.types";

// The same rules as in CreateUserDto on the backend
export const validateName = (name: string): string | undefined =>
  /^[A-Za-z\-' ]{2,30}$/.test(name)
    ? undefined
    : "2-30 characters: Latin letters, spaces, dashes and apostrophes";

export const validatePhone = (phone: string): string | undefined =>
  /^\+[1-9]\d{6,14}$/.test(phone)
    ? undefined
    : "Phone must look like +4915112345678";

const validateEmail = (email: string): string | undefined =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? undefined : "Email is not valid";

const validatePassword = (password: string): string | undefined =>
  /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{8,20}$/.test(password)
    ? undefined
    : "8-20 characters: a capital letter, a small letter and a digit";

export type UserFormErrors = Partial<Record<keyof CreateUserData, string>>;

export const validateUser = (data: CreateUserData): UserFormErrors => ({
  name: validateName(data.name),
  email: validateEmail(data.email),
  password: validatePassword(data.password),
  phone: validatePhone(data.phone),
});
```

**`src/pages/profile/styles.ts`**

```ts
import styled from "@emotion/styled";

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 480px;
`;
```

**`src/pages/profile/Register.tsx`**

```tsx
import { useState, type ChangeEvent, type SubmitEvent } from "react";
import { Navigate } from "react-router";

import Button from "../../components/common/Button/Button";
import Input from "../../components/common/Input/Input";
import { useCurrentUser } from "../../context/useCurrentUser";
import { createUser } from "../../features/users/users.service";
import {
  validateUser,
  type UserFormErrors,
} from "../../features/users/users.validation";
import { getErrorMessage } from "../../utils/apiClient";
import { Form } from "./styles";

function Register() {
  const { user, setUser } = useCurrentUser();
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
  });
  const [errors, setErrors] = useState<UserFormErrors>({});
  const [serverError, setServerError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // A registered user goes straight to the profile
  if (user) return <Navigate to="/profile" replace />;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValues({ ...values, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const newErrors = validateUser(values);
    setErrors(newErrors);
    if (Object.values(newErrors).some(Boolean)) return;

    setIsLoading(true);
    setServerError("");
    try {
      setUser(await createUser(values));
    } catch (error) {
      setServerError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <h1>Register</h1>
      <Form onSubmit={handleSubmit} noValidate>
        <Input
          id="name"
          name="name"
          label="Name"
          asterisk="*"
          placeholder="John Smith"
          value={values.name}
          onChange={handleChange}
          error={errors.name}
        />
        <Input
          id="email"
          name="email"
          type="email"
          label="Email"
          asterisk="*"
          placeholder="john@example.com"
          value={values.email}
          onChange={handleChange}
          error={errors.email}
        />
        <Input
          id="password"
          name="password"
          type="password"
          label="Password"
          asterisk="*"
          placeholder="Password"
          value={values.password}
          onChange={handleChange}
          error={errors.password}
        />
        <Input
          id="phone"
          name="phone"
          type="tel"
          label="Phone"
          asterisk="*"
          placeholder="+4915112345678"
          value={values.phone}
          onChange={handleChange}
          error={errors.phone}
        />
        <Button name="Register" type="submit" disabled={isLoading} />
        {serverError && <p role="alert">{serverError}</p>}
      </Form>
    </>
  );
}

export default Register;
```

При обновлении профиля бэкенд проверяет телефон строже (`@IsPhoneNumber`): номер должен быть реально возможным. Если он не подойдёт, под формой появится ошибка сервера.

**`src/pages/profile/EditProfileForm.tsx`**

```tsx
import { useState, type SubmitEvent } from "react";

import Button from "../../components/common/Button/Button";
import Input from "../../components/common/Input/Input";
import { useCurrentUser } from "../../context/useCurrentUser";
import { updateUser } from "../../features/users/users.service";
import { type User } from "../../features/users/users.types";
import {
  validateName,
  validatePhone,
} from "../../features/users/users.validation";
import { getErrorMessage } from "../../utils/apiClient";
import { Form } from "./styles";

function EditProfileForm({ user }: { user: User }) {
  const { setUser } = useCurrentUser();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [message, setMessage] = useState("");

  const nameError = validateName(name);
  const phoneError = validatePhone(phone);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      // The backend expects newName and newPhone, not name and phone
      setUser(await updateUser(user.id, { newName: name, newPhone: phone }));
      setMessage("Saved");
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  };

  return (
    <Form onSubmit={handleSubmit} noValidate>
      <Input
        id="newName"
        name="newName"
        label="Name"
        placeholder="John Smith"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={nameError}
      />
      <Input
        id="newPhone"
        name="newPhone"
        type="tel"
        label="Phone"
        placeholder="+4915112345678"
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        error={phoneError}
      />
      <Button name="Save" type="submit" disabled={!!nameError || !!phoneError} />
      {message && <p role="status">{message}</p>}
    </Form>
  );
}

export default EditProfileForm;
```

**`src/pages/profile/Profile.tsx`**

```tsx
import { useState } from "react";
import { Link, Navigate } from "react-router";

import Button from "../../components/common/Button/Button";
import Modal from "../../components/common/Modal/Modal";
import Spinner from "../../components/common/Spinner/Spinner";
import { useCurrentUser } from "../../context/useCurrentUser";
import { useCancelBooking } from "../../features/booking/hooks/useCancelBooking";
import { deleteUser } from "../../features/users/users.service";
import { getErrorMessage } from "../../utils/apiClient";
import { formatPrice } from "../../utils/formatPrice";
import EditProfileForm from "./EditProfileForm";

function Profile() {
  const { user, isLoading, setUser } = useCurrentUser();
  const { cancel, isLoading: isCancelling, error } = useCancelBooking();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  if (isLoading) return <Spinner />;
  if (!user) return <Navigate to="/register" replace />;

  const handleDelete = async () => {
    try {
      await deleteUser(user.id);
      setUser(null);
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    }
  };

  return (
    <>
      <h1>{user.name}</h1>
      <p>{user.email}</p>

      <h2>My booking</h2>
      {user.room ? (
        <>
          <p>
            {user.room.type}, room {user.room.number},{" "}
            {formatPrice(user.room.pricePerNight)} per night
          </p>
          <Button
            name="Cancel booking"
            isRed
            disabled={isCancelling}
            onClick={cancel}
          />
        </>
      ) : (
        <p>
          No booking yet. <Link to="/rooms">Choose a room</Link>
        </p>
      )}
      {error && <p role="alert">{error}</p>}

      <h2>Edit profile</h2>
      <EditProfileForm user={user} />

      <Button
        name="Delete profile"
        isRed
        onClick={() => setIsModalOpen(true)}
      />
      {isModalOpen && (
        <Modal title="Delete profile?" onClose={() => setIsModalOpen(false)}>
          <p>Your booking will be cancelled too.</p>
          {deleteError && <p role="alert">{deleteError}</p>}
          <Button name="Delete" isRed onClick={handleDelete} />
        </Modal>
      )}
    </>
  );
}

export default Profile;
```

**Изменить** `App.tsx`:

```tsx
import Register from "./pages/profile/Register";
import Profile from "./pages/profile/Profile";

<Route path="/register" element={<Register />} />
<Route path="/profile" element={<Profile />} />
```

**Проверка:** регистрация → F5 (вы остались в профиле) → бронь номера → отмена брони.

---

## Шаг 11. AI-чат и главная

Для чата на бэкенде нужны `GEMINI_API_KEY` и `GEMINI_MODEL` в `.env`.

**`src/features/ai/ai.service.ts`**

```ts
import { apiClient } from "../../utils/apiClient";

export const askAi = async (message: string): Promise<string> => {
  const response = await apiClient.post<string>(
    "/ai/chatAi",
    { message },
    { responseType: "text" }, // the backend answers with plain text, not JSON
  );
  return response.data;
};
```

**`src/features/ai/components/AiChat/styles.ts`**

```ts
import styled from "@emotion/styled";

export const ChatForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

export const Answer = styled.p`
  padding: 16px;
  border-radius: 8px;
  background-color: var(--accent-bg);
  white-space: pre-wrap;
`;
```

**`src/features/ai/components/AiChat/AiChat.tsx`**

```tsx
import { useState, type SubmitEvent } from "react";

import Button from "../../../../components/common/Button/Button";
import Input from "../../../../components/common/Input/Input";
import { getErrorMessage } from "../../../../utils/apiClient";
import { askAi } from "../../ai.service";
import { Answer, ChatForm } from "./styles";

function AiChat() {
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    setIsLoading(true);
    setError("");
    try {
      setAnswer(await askAi(message.trim()));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ChatForm onSubmit={handleSubmit}>
      <Input
        id="ai-message"
        name="message"
        label="Ask our AI assistant"
        placeholder="What can I see in the city?"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      <Button
        name={isLoading ? "Thinking..." : "Ask"}
        type="submit"
        disabled={isLoading || !message.trim()}
      />
      {error && <p role="alert">{error}</p>}
      {answer && <Answer>{answer}</Answer>}
    </ChatForm>
  );
}

export default AiChat;
```

**`src/pages/home/Home.tsx`**

```tsx
import { Link } from "react-router";

import Spinner from "../../components/common/Spinner/Spinner";
import AiChat from "../../features/ai/components/AiChat/AiChat";
import RoomCard from "../../features/rooms/components/RoomCard/RoomCard";
import { RoomGrid } from "../../features/rooms/components/RoomCard/styles";
import { useRooms } from "../../features/rooms/hooks/useRooms";

function Home() {
  const { rooms, isLoading, error } = useRooms();
  const freeRooms = rooms.filter((room) => !room.isBooked).slice(0, 3);

  return (
    <>
      <h1>Welcome to AIT Lux Hotel</h1>

      <h2>Available rooms</h2>
      {isLoading && <Spinner />}
      {error && <p role="alert">{error}</p>}
      <RoomGrid>
        {freeRooms.map((room) => (
          <RoomCard key={room.id} room={room} />
        ))}
      </RoomGrid>
      <Link to="/rooms">All rooms</Link>

      <AiChat />
    </>
  );
}

export default Home;
```

**Изменить** `App.tsx`: добавить импорт и заменить старую строку с `path="/"`:

```tsx
import Home from "./pages/home/Home";

<Route path="/" element={<Home />} />
```

---

## Шаг 12. Админка

> На бэкенде нет проверки прав, поэтому `/admin` может открыть любой. Для учебного проекта это допустимо, для реального – нет.

| Ограничение бэкенда | Что это значит здесь |
|---|---|
| Роль не приходит в ответе | Можно назначить роль, но нельзя показать текущую |
| `GET /users` возвращает только активных | Для восстановления `id` удалённого пользователя вводится вручную |
| При смене типа номера цена не проверяется | После смены типа цена может быть ниже минимальной |

Минимальные цены те же, что в `RoomPriceValidation`:

**`src/features/rooms/rooms.validation.ts`**

```ts
import { type CreateRoomData, type RoomType } from "./rooms.types";

// The same rules as in RoomPriceValidation on the backend
const MIN_PRICE: Record<RoomType, { small: number; large: number }> = {
  STANDARD: { small: 500, large: 900 },
  PREMIUM: { small: 1000, large: 1400 },
  LUX: { small: 1500, large: 2000 },
};

export const validateRoom = (data: CreateRoomData): string => {
  if (!Number.isInteger(data.number) || data.number < 1) {
    return "Room number must be a positive integer";
  }
  if (!Number.isInteger(data.numberOfRooms) || data.numberOfRooms < 1) {
    return "Number of rooms must be a positive integer";
  }

  const { small, large } = MIN_PRICE[data.type];
  const minPrice = data.numberOfRooms >= 3 ? large : small;

  if (data.pricePerNight < minPrice || data.pricePerNight > 99999.99) {
    return `Price must be from ${minPrice} to 99999.99`;
  }

  return "";
};
```

**`src/features/users/hooks/useUsers.ts`**

```ts
import { useEffect, useState } from "react";

import { getErrorMessage } from "../../../utils/apiClient";
import { getUsers } from "../users.service";
import { type User } from "../users.types";

export const useUsers = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    getUsers()
      .then((data) => {
        setUsers(data);
        setError("");
      })
      .catch((err: unknown) => setError(getErrorMessage(err)))
      .finally(() => setIsLoading(false));
  }, [reloadCount]);

  const reload = () => setReloadCount((count) => count + 1);

  return { users, isLoading, error, reload };
};
```

**`src/pages/admin/styles.ts`**

```ts
import styled from "@emotion/styled";

export const AdminForm = styled.form`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  align-items: end;
  gap: 16px;
`;

export const Row = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  align-items: center;
  gap: 16px;
  padding: 16px 0;
  border-bottom: 1px solid var(--border);
`;
```

**`src/pages/admin/AdminRooms.tsx`**

```tsx
import { useState, type SubmitEvent } from "react";

import Button from "../../components/common/Button/Button";
import Input from "../../components/common/Input/Input";
import Select from "../../components/common/Select/Select";
import Spinner from "../../components/common/Spinner/Spinner";
import { useRooms } from "../../features/rooms/hooks/useRooms";
import {
  createRoom,
  deleteRoom,
  setRoomType,
} from "../../features/rooms/rooms.service";
import { ROOM_TYPES, type RoomType } from "../../features/rooms/rooms.types";
import { validateRoom } from "../../features/rooms/rooms.validation";
import { getErrorMessage } from "../../utils/apiClient";
import { formatPrice } from "../../utils/formatPrice";
import { AdminForm, Row } from "./styles";

const typeOptions = ROOM_TYPES.map((type) => ({ value: type, label: type }));

function AdminRooms() {
  const { rooms, isLoading, error, reload } = useRooms();
  const [number, setNumber] = useState("");
  const [numberOfRooms, setNumberOfRooms] = useState("");
  const [type, setType] = useState<RoomType>("STANDARD");
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");

  // Runs a request, shows its result and loads the list again
  const run = async (request: () => Promise<unknown>, success: string) => {
    try {
      await request();
      setMessage(success);
      reload();
    } catch (err) {
      setMessage(getErrorMessage(err));
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    // Input values are strings, the backend expects numbers
    const data = {
      number: Number(number),
      numberOfRooms: Number(numberOfRooms),
      type,
      pricePerNight: Number(price),
    };
    const validationError = validateRoom(data);

    if (validationError) {
      setMessage(validationError);
      return;
    }

    run(() => createRoom(data), "Room created");
  };

  return (
    <section>
      <h2>Rooms</h2>
      <AdminForm onSubmit={handleSubmit} noValidate>
        <Input
          id="room-number"
          name="number"
          type="number"
          label="Room number"
          placeholder="101"
          value={number}
          onChange={(event) => setNumber(event.target.value)}
        />
        <Input
          id="room-count"
          name="numberOfRooms"
          type="number"
          label="Number of rooms"
          placeholder="2"
          value={numberOfRooms}
          onChange={(event) => setNumberOfRooms(event.target.value)}
        />
        <Select
          id="room-type"
          name="type"
          label="Type"
          value={type}
          options={typeOptions}
          onChange={(event) => setType(event.target.value as RoomType)}
        />
        <Input
          id="room-price"
          name="pricePerNight"
          type="number"
          label="Price per night"
          placeholder="500"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
        <Button name="Create room" type="submit" />
      </AdminForm>

      {message && <p role="status">{message}</p>}
      {isLoading && <Spinner />}
      {error && <p role="alert">{error}</p>}

      {rooms.map((room) => (
        <Row key={room.id}>
          <span>
            Room {room.number}, {formatPrice(room.pricePerNight)}
          </span>
          <Select
            id={`type-${room.id}`}
            name="type"
            label="Type"
            value={room.type}
            options={typeOptions}
            onChange={(event) =>
              run(
                () => setRoomType(room.id, event.target.value as RoomType),
                "Type changed",
              )
            }
          />
          <Button
            name={room.isBooked ? "Booked" : "Delete"}
            isRed
            disabled={room.isBooked}
            onClick={() => run(() => deleteRoom(room.id), "Room deleted")}
          />
        </Row>
      ))}
    </section>
  );
}

export default AdminRooms;
```

**`src/pages/admin/AdminUsers.tsx`**

```tsx
import { useState } from "react";

import Button from "../../components/common/Button/Button";
import Input from "../../components/common/Input/Input";
import Spinner from "../../components/common/Spinner/Spinner";
import { useUsers } from "../../features/users/hooks/useUsers";
import { restoreUser, setUserRole } from "../../features/users/users.service";
import { USER_ROLES } from "../../features/users/users.types";
import { getErrorMessage } from "../../utils/apiClient";
import { Row } from "./styles";

function AdminUsers() {
  const { users, isLoading, error, reload } = useUsers();
  const [restoreId, setRestoreId] = useState("");
  const [message, setMessage] = useState("");

  const run = async (request: () => Promise<unknown>, success: string) => {
    try {
      await request();
      setMessage(success);
      reload();
    } catch (err) {
      setMessage(getErrorMessage(err));
    }
  };

  return (
    <section>
      <h2>Users</h2>
      <Row>
        <Input
          id="restore-id"
          name="restoreId"
          type="number"
          label="Deleted user id"
          placeholder="1"
          value={restoreId}
          onChange={(event) => setRestoreId(event.target.value)}
        />
        <Button
          name="Restore"
          disabled={!restoreId}
          onClick={() =>
            run(() => restoreUser(Number(restoreId)), "User restored")
          }
        />
      </Row>

      {message && <p role="status">{message}</p>}
      {isLoading && <Spinner />}
      {error && <p role="alert">{error}</p>}

      {users.map((user) => (
        <Row key={user.id}>
          <span>
            #{user.id} {user.name}, {user.email}
          </span>
          <span>{user.room ? `Room ${user.room.number}` : "No booking"}</span>
          {USER_ROLES.map((role) => (
            <Button
              key={role}
              name={`Set ${role}`}
              onClick={() =>
                run(
                  () => setUserRole(user.id, role),
                  `${user.name} is now ${role}`,
                )
              }
            />
          ))}
        </Row>
      ))}
    </section>
  );
}

export default AdminUsers;
```

**`src/pages/admin/Admin.tsx`**

```tsx
import AdminRooms from "./AdminRooms";
import AdminUsers from "./AdminUsers";

function Admin() {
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

**Заменить** `App.tsx` на готовую версию:

**`src/App.tsx`**

```tsx
import { Route, Routes } from "react-router";

import GlobalStyles from "./styles/GlobalStyles";
import Layout from "./components/layout/Layout/Layout";
import Home from "./pages/home/Home";
import RoomList from "./pages/rooms/RoomList";
import RoomDetails from "./pages/rooms/RoomDetails";
import Register from "./pages/profile/Register";
import Profile from "./pages/profile/Profile";
import Admin from "./pages/admin/Admin";

function App() {
  return (
    <>
      <GlobalStyles />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/rooms" element={<RoomList />} />
          <Route path="/rooms/:id" element={<RoomDetails />} />
          <Route path="/register" element={<Register />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
```

---

## Шаг 13. Фото и дизайн из Figma

Бэкенд не хранит фото, поэтому выбираем картинку по типу номера.

**1.** Экспортируйте из Figma три фото в `src/assets/images`: `standard.jpg`, `premium.jpg`, `lux.jpg`.

**2. Создать:**

**`src/features/rooms/roomImages.ts`**

```ts
import lux from "../../assets/images/lux.jpg";
import premium from "../../assets/images/premium.jpg";
import standard from "../../assets/images/standard.jpg";
import { type RoomType } from "./rooms.types";

export const roomImages: Record<RoomType, string> = {
  STANDARD: standard,
  PREMIUM: premium,
  LUX: lux,
};
```

**3. Добавить** в конец `src/features/rooms/components/RoomCard/styles.ts`:

```ts
export const RoomImage = styled.img`
  width: 100%;
  height: 180px;
  border-radius: 8px;
  object-fit: cover;
`;
```

**4. Изменить** `RoomCard.tsx`: добавить импорты и картинку первой строкой внутри `<Card>`:

```tsx
import { roomImages } from "../../roomImages";
import { Card, DetailsLink, RoomImage, Status } from "./styles";

<RoomImage src={roomImages[room.type]} alt={`${room.type} room`} />
```

**5. Перенести дизайн:**

| Из Figma | Куда |
|---|---|
| Основной цвет | `--accent`, `--accent-bg`, `--accent-border` в `GlobalStyles.tsx` |
| Цвет текста и рамок | `--text`, `--text-h`, `--border` в `GlobalStyles.tsx` |
| Шрифты | `--sans`, `--heading` в `GlobalStyles.tsx` |
| Цвет и высота кнопок | `components/common/Button/styles.ts` (сейчас синий цвет задан прямо там) |
| Меню и подвал | `styles.ts` в `Header` и `Footer` |
| Секции главной | Новые компоненты в `src/pages/home/`, создавать как в шаге 5 |

Даты заезда, оплату и отзывы из макета не переносите: на бэкенде их нет.

---

## Шаг 14. Финальная проверка

```bash
npm run lint
npm run build
```

| № | Действие | Результат |
|---|---|---|
| 1 | Отправить пустую форму регистрации | Ошибки под полями |
| 2 | Зарегистрироваться | Открылся профиль |
| 3 | Зарегистрировать тот же email ещё раз в режиме инкогнито | Ошибка «this email is already exists» |
| 4 | Нажать F5 | Пользователь остался |
| 5 | Забронировать номер | Номер виден в профиле |
| 6 | Открыть другой номер | Кнопка неактивна: у гостя уже есть бронь |
| 7 | Отменить бронь | Номер снова `Available` |
| 8 | Создать LUX за 100 в `/admin` | Ошибка о минимальной цене |
| 9 | Удалить профиль | Открылась регистрация |
| 10 | Открыть сайт на ширине телефона | Ничего не выходит за край экрана |
