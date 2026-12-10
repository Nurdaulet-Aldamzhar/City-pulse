const RESIDENT_TOKEN_KEY = "cp_resident_token";

export interface ResidentUser {
  id: number;
  name: string;
  email: string;
  createdAt: number;
}

export interface AuthResponse {
  accessToken: string;
  user: ResidentUser;
}

export const residentTokenStore = {
  get(): string {
    try {
      return sessionStorage.getItem(RESIDENT_TOKEN_KEY) ?? "";
    } catch {
      return "";
    }
  },

  set(token: string): void {
    try {
      sessionStorage.setItem(RESIDENT_TOKEN_KEY, token);
    } catch {
      // Хранилище может быть недоступно в приватном режиме.
    }
  },

  clear(): void {
    try {
      sessionStorage.removeItem(RESIDENT_TOKEN_KEY);
    } catch {
      // Ничего не делаем.
    }
  },
};

export async function residentApi<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = residentTokenStore.get();

  if (init.body && !(init.body instanceof FormData)) {
    headers.set("content-type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(path, {
      ...init,
      headers,
    });
  } catch {
    throw new Error("Нет связи с сервером. Проверьте, запущен ли backend.");
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      body?.message ?? "Не удалось выполнить запрос. Попробуйте ещё раз.";

    throw new Error(Array.isArray(message) ? message.join(", ") : message);
  }

  return body as T;
}
