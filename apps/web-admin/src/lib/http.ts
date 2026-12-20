import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';

/* ------------------------------------------------------------------
 * Session token storage
 * rememberMe=true  -> localStorage (persistent)
 * rememberMe=false -> sessionStorage (current tab only)
 * ------------------------------------------------------------------ */
export const ADMIN_TOKEN_KEY = 'csm_admin_token';
export const ADMIN_FLASH_KEY = 'csm_admin_flash';

function safeStorageGet(storage: Storage): string | null {
  try {
    return storage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

function safeStorageSet(storage: Storage, token: string | null): void {
  try {
    if (token) {
      storage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      storage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // Storage may be unavailable (private mode/quota); ignore silently.
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return safeStorageGet(window.localStorage) ?? safeStorageGet(window.sessionStorage);
}

export function setStoredToken(token: string, rememberMe: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (rememberMe) {
    safeStorageSet(window.localStorage, token);
    safeStorageSet(window.sessionStorage, null);
  } else {
    safeStorageSet(window.sessionStorage, token);
    safeStorageSet(window.localStorage, null);
  }
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') {
    return;
  }
  safeStorageSet(window.localStorage, null);
  safeStorageSet(window.sessionStorage, null);
}

export function setFlashMessage(message: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(ADMIN_FLASH_KEY, message);
  } catch {
    // ignore
  }
}

export function consumeFlashMessage(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const message = window.sessionStorage.getItem(ADMIN_FLASH_KEY);
    if (message) {
      window.sessionStorage.removeItem(ADMIN_FLASH_KEY);
    }
    return message;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------
 * API envelope & structured error
 * ------------------------------------------------------------------ */
export interface ApiEnvelope<T = unknown> {
  code: number;
  message: string;
  data: T;
  request_id?: string;
}

export type ApiErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'rate_limit'
  | 'server'
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'business'
  | 'unknown';

export interface ApiErrorOptions {
  status?: number;
  requestId?: string;
  kind?: ApiErrorKind;
}

export class ApiError extends Error {
  readonly code: number;
  readonly data: unknown;
  readonly status?: number;
  readonly requestId?: string;
  readonly kind: ApiErrorKind;

  constructor(
    code: number,
    message: string,
    data: unknown = null,
    options: ApiErrorOptions = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.data = data;
    this.status = options.status;
    this.requestId = options.requestId;
    this.kind = options.kind ?? resolveErrorKind(code, options.status);
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  /** Field-level validation errors from `data.errors`. */
  get fieldErrors(): Record<string, string[]> | null {
    if (
      this.data &&
      typeof this.data === 'object' &&
      'errors' in this.data &&
      (this.data as { errors?: unknown }).errors &&
      typeof (this.data as { errors?: unknown }).errors === 'object'
    ) {
      return (this.data as { errors: Record<string, string[]> }).errors;
    }
    return null;
  }

  get isUnauthorized(): boolean {
    return this.code === 40101 || this.code === 40102 || this.status === 401;
  }

  get isForbidden(): boolean {
    return this.kind === 'forbidden';
  }

  get isValidation(): boolean {
    return this.kind === 'validation';
  }

  get isConflict(): boolean {
    return this.kind === 'conflict';
  }

  get isNotFound(): boolean {
    return this.kind === 'not_found';
  }
}

function resolveErrorKind(code: number, status?: number): ApiErrorKind {
  if (code === 40101 || code === 40102 || status === 401) return 'unauthorized';
  if (code >= 40301 && code <= 40303) return 'forbidden';
  if (status === 403) return 'forbidden';
  if (code === 40401 || status === 404) return 'not_found';
  if (
    (code >= 40901 && code <= 40911) ||
    (code >= 40900 && code < 41000) ||
    status === 409
  ) {
    return 'conflict';
  }
  if (code >= 42201 && code <= 42299) return 'validation';
  if (status === 422) return 'validation';
  if (code === 42901 || status === 429) return 'rate_limit';
  if (code >= 50000 || (status !== undefined && status >= 500)) return 'server';
  return 'unknown';
}

/* ------------------------------------------------------------------
 * Auth failure handling (single-flight, avoid duplicate redirects)
 * ------------------------------------------------------------------ */
let handlingAuthFailure = false;

function handleAuthFailure(code: number, message?: string): void {
  clearStoredSession();

  if (typeof window === 'undefined') {
    return;
  }

  const flash =
    code === 40102
      ? '当前账号已被禁用，请联系超级管理员'
      : message?.trim() || '登录已过期，请重新登录';
  setFlashMessage(flash);

  if (handlingAuthFailure) {
    return;
  }

  handlingAuthFailure = true;

  window.setTimeout(() => {
    handlingAuthFailure = false;
  }, 1500);

  const { pathname, search } = window.location;
  if (pathname === '/login') {
    return;
  }

  const redirect = `${pathname}${search}`;
  const target = redirect && redirect !== '/' ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login';
  window.location.replace(target);
}

/* ------------------------------------------------------------------
 * Axios instance
 * ------------------------------------------------------------------ */
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') || '/api/v1/admin';

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const url = config.url ?? '';
  const isLoginRequest = url === '/auth/login' || url.endsWith('/auth/login');

  if (!isLoginRequest) {
    const token = getStoredToken();
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }
  }

  // Let the browser/Axios generate the multipart boundary.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    config.headers.delete('Content-Type');
  }

  return config;
});

http.interceptors.response.use(
  (response: AxiosResponse) => {
    const payload = response.data as ApiEnvelope<unknown> | undefined;

    // Unified envelope: { code, message, data, request_id }
    if (payload && typeof payload === 'object' && 'code' in payload) {
      if (payload.code === 200) {
        return payload.data as never;
      }

      const error = new ApiError(
        payload.code,
        payload.message || '请求失败，请稍后重试',
        payload.data ?? null,
        {
          status: response.status,
          requestId: payload.request_id,
        },
      );

      if (payload.code === 40101 || payload.code === 40102) {
        handleAuthFailure(payload.code, payload.message);
      }

      return Promise.reject(error);
    }

    // Non-envelope responses (e.g. blobs) pass through untouched.
    return response.data as never;
  },
  (error: AxiosError<ApiEnvelope<unknown>>) => {
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(
        new ApiError(-1, '请求已取消', null, { kind: 'cancelled' }),
      );
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return Promise.reject(
        new ApiError(0, '请求超时，请检查网络后重试', null, { kind: 'timeout' }),
      );
    }

    if (!error.response) {
      return Promise.reject(
        new ApiError(0, '网络连接失败，请检查网络或本地后端服务', null, { kind: 'network' }),
      );
    }

    const { status, data: body } = error.response;
    const code = typeof body?.code === 'number' ? body.code : status;
    const fallbackMessage =
      status >= 500
        ? '服务器内部错误，请稍后重试'
        : status === 403
          ? '无权执行该操作'
          : status === 404
            ? '资源不存在或已不可见'
            : '请求失败，请稍后重试';
    const message = body?.message || fallbackMessage;

    if (code === 40101 || code === 40102) {
      handleAuthFailure(code, message);
    }

    return Promise.reject(
      new ApiError(code, message, body?.data ?? null, {
        status,
        requestId: body?.request_id,
      }),
    );
  },
);

/* ------------------------------------------------------------------
 * Typed request helpers (response interceptor already unwraps `data`)
 * ------------------------------------------------------------------ */
export function request<T>(config: AxiosRequestConfig): Promise<T> {
  return http.request(config) as unknown as Promise<T>;
}

export function apiGet<T>(
  url: string,
  config?: Omit<AxiosRequestConfig, 'url' | 'method'>,
): Promise<T> {
  return request<T>({ ...config, method: 'GET', url });
}

export function apiPost<T>(
  url: string,
  data?: unknown,
  config?: Omit<AxiosRequestConfig, 'url' | 'method' | 'data'>,
): Promise<T> {
  return request<T>({ ...config, method: 'POST', url, data });
}

export function apiPut<T>(
  url: string,
  data?: unknown,
  config?: Omit<AxiosRequestConfig, 'url' | 'method' | 'data'>,
): Promise<T> {
  return request<T>({ ...config, method: 'PUT', url, data });
}

export function apiPatch<T>(
  url: string,
  data?: unknown,
  config?: Omit<AxiosRequestConfig, 'url' | 'method' | 'data'>,
): Promise<T> {
  return request<T>({ ...config, method: 'PATCH', url, data });
}

export function apiDelete<T>(
  url: string,
  config?: Omit<AxiosRequestConfig, 'url' | 'method'>,
): Promise<T> {
  return request<T>({ ...config, method: 'DELETE', url });
}

export function getApiErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  if (error instanceof Error) {
    return error.message || fallback;
  }
  return fallback;
}

export function getApiFieldErrors(error: unknown): Record<string, string[]> {
  if (error instanceof ApiError && error.fieldErrors) {
    return error.fieldErrors;
  }
  return {};
}

export default http;
