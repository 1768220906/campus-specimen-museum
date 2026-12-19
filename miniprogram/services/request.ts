import { ENV } from '../config/env';
import { authStore } from '../store/auth';

export type AuthMode = 'none' | 'optional' | 'required';

export interface ApiEnvelope<T = any> {
  code: number;
  message: string;
  data: T;
  request_id: string;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_more: boolean;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: PaginationMeta;
}

export class ApiRequestError extends Error {
  code: number;
  httpStatus: number;
  data: any;
  requestId: string;

  constructor(message: string, code: number, httpStatus: number, data: any = null, requestId = '') {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.data = data;
    this.requestId = requestId;
  }
}

export interface RequestOptions {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  data?: Record<string, any>;
  params?: Record<string, any>;
  auth?: AuthMode;
  idempotencyKey?: string;
  silentError?: boolean;
}

export function generateIdempotencyKey(prefix = 'mp'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function buildQuery(params?: Record<string, any>): string {
  if (!params) return '';
  const pairs: string[] = [];
  Object.keys(params).forEach((key) => {
    const val = params[key];
    if (val === undefined || val === null || val === '') return;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
  });
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

export function request<T = any>(options: RequestOptions): Promise<T> {
  const authMode: AuthMode = options.auth ?? 'none';
  const token = authStore.getToken();

  if (authMode === 'required' && !token) {
    authStore.requireLogin();
    return Promise.reject(new ApiRequestError('请先登录', 40101, 401));
  }

  const header: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  if ((authMode === 'required' || authMode === 'optional') && token) {
    header.Authorization = `Bearer ${token}`;
  }

  const visitorId = authStore.getVisitorId();
  if (visitorId) {
    header['X-Visitor-Id'] = visitorId;
  }

  if (options.idempotencyKey) {
    header['X-Idempotency-Key'] = options.idempotencyKey;
  }

  const query = buildQuery(options.params);
  const fullUrl = `${ENV.apiBaseUrl}${options.url}${query}`;

  return new Promise<T>((resolve, reject) => {
    wx.request({
      url: fullUrl,
      method: (options.method || 'GET') as any,
      data: options.data,
      header,
      timeout: ENV.timeout,
      success: (res) => {
        const resHeaders = res.header || {};
        const newVisitorId = resHeaders['X-Visitor-Id'] || resHeaders['x-visitor-id'];
        if (newVisitorId) {
          authStore.setVisitorId(String(newVisitorId));
        }

        const body = res.data as ApiEnvelope<T> | undefined;
        if (res.statusCode === 200 && body && body.code === 200) {
          resolve(body.data);
          return;
        }

        const code = body?.code ?? res.statusCode;
        const message = body?.message || '请求失败，请稍后重试';
        const requestId = body?.request_id || '';

        if (code === 40101 || code === 40102) {
          authStore.clearSession();
          if (!options.silentError) {
            wx.showToast({ title: code === 40102 ? '账号已被禁用' : '请重新登录', icon: 'none' });
          }
        } else if (!options.silentError) {
          wx.showToast({ title: message, icon: 'none', duration: 2200 });
        }

        reject(new ApiRequestError(message, code, res.statusCode, body?.data ?? null, requestId));
      },
      fail: () => {
        const err = new ApiRequestError('网络连接失败，请检查网络或本地后端服务', 0, 0);
        if (!options.silentError) {
          wx.showToast({ title: err.message, icon: 'none', duration: 2200 });
        }
        reject(err);
      },
    });
  });
}
