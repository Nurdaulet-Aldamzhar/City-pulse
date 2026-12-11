const TOKEN_KEY = 'cp_token';
const NAME_KEY = 'cp_admin_name';

/** Токен администратора живёт только в этой вкладке (sessionStorage). */
export const tokenStore = {
  get(): string {
    try {
      return sessionStorage.getItem(TOKEN_KEY) ?? '';
    } catch {
      return '';
    }
  },
  set(value: string): void {
    try {
      sessionStorage.setItem(TOKEN_KEY, value);
    } catch {
      /* приватный режим: токен просто не запомнится */
    }
  },
};

/**
 * Имя сотрудника для журнала действий. Токен общий, поэтому по нему не понять, кто что сделал.
 * Имя хранится в браузере и уходит в заголовке X-Admin-Name.
 */
export const adminNameStore = {
  get(): string {
    try {
      return localStorage.getItem(NAME_KEY) ?? '';
    } catch {
      return '';
    }
  },
  set(value: string): void {
    try {
      localStorage.setItem(NAME_KEY, value);
    } catch {
      /* имя просто не запомнится */
    }
  },
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Достаёт читаемое сообщение из ответа NestJS: `message` бывает строкой или массивом строк. */
function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message;
    if (Array.isArray(m)) return String(m[0]);
    if (typeof m === 'string') return m;
  }
  if (status === 429) return 'Слишком много обращений с одного адреса. Попробуйте через минуту.';
  return `Ошибка ${status}`;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('content-type', 'application/json');
  const token = tokenStore.get();
  if (token) headers.set('x-admin-token', token);
  // HTTP-заголовки не принимают кириллицу, поэтому имя кодируется.
  const name = adminNameStore.get().trim();
  if (name) headers.set('x-admin-name', encodeURIComponent(name));

  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте, что бэкенд запущен.');
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* пустой ответ */
  }
  if (!res.ok) throw new ApiError(res.status, messageFrom(body, res.status));
  return body as T;
}