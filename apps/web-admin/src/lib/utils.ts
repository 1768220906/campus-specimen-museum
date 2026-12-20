import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge conditional class names while resolving Tailwind conflicts.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

function toValidDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Format a date/time value as `YYYY-MM-DD HH:mm`.
 */
export function formatDateTime(
  value?: string | number | Date | null,
  fallback = '—',
): string {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    // Plain date or datetime string without timezone: format directly to avoid TZ drift.
    const plain = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
    if (plain && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
      return plain[2] ? `${plain[1]} ${plain[2]}` : `${plain[1]} 00:00`;
    }
  }

  const date = toValidDate(value);
  if (!date) {
    return fallback;
  }

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}`;
}

/**
 * Format a date value as `YYYY-MM-DD`.
 */
export function formatDate(
  value?: string | number | Date | null,
  fallback = '—',
): string {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const plain = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (plain) {
      return plain[1];
    }
  }

  const date = toValidDate(value);
  if (!date) {
    return fallback;
  }

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Resolve a media path (stored path or absolute URL) into a browser-usable URL.
 * Relative paths are served from Laravel's public storage disk (`/storage/...`)
 * or the configured backend origin (`VITE_MEDIA_BASE_URL`).
 */
export function resolveMediaUrl(path?: string | null): string {
  if (!path) {
    return '';
  }

  const value = path.trim();
  if (!value) {
    return '';
  }

  if (
    value.startsWith('data:') ||
    value.startsWith('blob:') ||
    /^https?:\/\//i.test(value) ||
    value.startsWith('//')
  ) {
    return value;
  }

  const mediaBase = import.meta.env.VITE_MEDIA_BASE_URL?.trim().replace(/\/+$/, '') || '';

  if (value.startsWith('/')) {
    if (mediaBase && (value.startsWith('/storage/') || value.startsWith('/api/v1/media/'))) {
      return `${mediaBase}${value}`;
    }
    return value;
  }

  const normalized = value.replace(/^storage\//i, '').replace(/^\/+/, '');
  return `${mediaBase}/storage/${normalized}`;
}

/**
 * Generate a unique key for idempotent write requests (`X-Idempotency-Key`).
 */
export function generateIdempotencyKey(prefix = 'wa'): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}_${Date.now()}_${cryptoApi.randomUUID()}`;
  }

  const random = Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${random}`;
}

/**
 * Format an integer count with thousands separators.
 */
export function formatNumber(value?: number | string | null, fallback = '—'): string {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return numeric.toLocaleString('zh-CN');
}
