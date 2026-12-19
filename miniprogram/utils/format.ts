import { ENV } from '../config/env';

export function resolveMediaUrl(pathOrUrl?: string | null): string {
  if (!pathOrUrl) return '';
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const origin = ENV.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  if (pathOrUrl.startsWith('/')) {
    return `${origin}${pathOrUrl}`;
  }
  return `${origin}/storage/${pathOrUrl}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const RESERVATION_STATUS_MAP: Record<string, { label: string; tone: string }> = {
  pending_review: { label: '待审核', tone: 'warning' },
  approved: { label: '已通过', tone: 'success' },
  rejected: { label: '已拒绝', tone: 'error' },
  cancelled: { label: '已取消', tone: 'muted' },
  visited: { label: '已到馆', tone: 'primary' },
  no_show: { label: '未到馆', tone: 'error' },
};

export const BORROWING_STATUS_MAP: Record<string, { label: string; tone: string }> = {
  pending_review: { label: '待审核', tone: 'warning' },
  pending_lend: { label: '待借出', tone: 'primary' },
  rejected: { label: '已拒绝', tone: 'error' },
  cancelled: { label: '已取消', tone: 'muted' },
  lent: { label: '已借出', tone: 'primary' },
  partially_returned: { label: '部分归还', tone: 'warning' },
  overdue: { label: '已逾期', tone: 'error' },
  returned: { label: '已归还', tone: 'success' },
};

export const ACTIVITY_REG_STATUS_MAP: Record<string, { label: string; tone: string }> = {
  pending_review: { label: '待审核', tone: 'warning' },
  approved: { label: '报名成功', tone: 'success' },
  rejected: { label: '未通过', tone: 'error' },
  cancelled: { label: '已取消', tone: 'muted' },
  attended: { label: '已参加', tone: 'primary' },
  no_show: { label: '未到场', tone: 'error' },
};

export const ACTIVITY_CATEGORY_MAP: Record<string, string> = {
  specimen_making: '标本制作',
  lecture: '科普讲座',
  campus_tour: '校园导览',
  other: '其他活动',
};

export const ANNOUNCEMENT_CATEGORY_MAP: Record<string, string> = {
  open_notice: '开馆通知',
  visit_notice: '参观须知',
  activity_notice: '活动通知',
  closure_notice: '闭馆公告',
  other_notice: '其他公告',
};

export const PURPOSE_TYPE_MAP: Record<string, string> = {
  teaching: '课堂教学',
  research: '科研实验',
  campus_display: '校园展陈',
  other: '其他用途',
};
