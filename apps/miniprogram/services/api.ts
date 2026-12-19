import { request, generateIdempotencyKey, PaginatedData } from './request';
import { uploadFile } from './upload';
import { UserProfile } from '../store/auth';

// 1. Auth (U-AUTH-01..02)
export const authApi = {
  wechatLogin: (code: string) =>
    request<{ token: string; token_type: string; expires_at: string; user: UserProfile }>({
      url: '/auth/wechat-login',
      method: 'POST',
      data: { code },
      auth: 'none',
    }),
  logout: () =>
    request({
      url: '/auth/logout',
      method: 'POST',
      auth: 'required',
    }),
};

// 2. User Profile & Overview (U-USER-01..05)
export const userApi = {
  getProfile: () =>
    request<UserProfile>({ url: '/user/profile', auth: 'required' }),
  updateProfile: (data: Record<string, any>) =>
    request<UserProfile>({ url: '/user/profile', method: 'PATCH', data, auth: 'required' }),
  sendPhoneCode: (phone: string) =>
    request({ url: '/user/phone-code', method: 'POST', data: { phone }, auth: 'required' }),
  bindPhone: (phone: string, code: string) =>
    request<UserProfile>({ url: '/user/bind-phone', method: 'POST', data: { phone, code }, auth: 'required' }),
  getOverview: () =>
    request<Record<string, any>>({ url: '/user/overview', auth: 'required', silentError: true }),
};

// 3. Public Home, Banners & Settings (U-PUB-01..03)
export const homeApi = {
  getHome: () => request<any>({ url: '/home', auth: 'optional' }),
  getBanners: () => request<{ items: any[] }>({ url: '/banners', auth: 'none' }),
  getSettings: () => request<any>({ url: '/public/settings', auth: 'none' }),
};

// 4. Specimens, Favorites & Browse History (U-SP-01..09)
export const specimenApi = {
  getCategories: () => request<{ items: any[] }>({ url: '/specimen-categories', auth: 'none' }),
  getList: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/specimens', params, auth: 'optional' }),
  search: (params: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/specimens/search', params, auth: 'optional' }),
  getDetail: (id: number) =>
    request<any>({ url: `/specimens/${id}`, auth: 'optional' }),
  favorite: (id: number) =>
    request({ url: `/specimens/${id}/favorite`, method: 'POST', auth: 'required' }),
  unfavorite: (id: number) =>
    request({ url: `/specimens/${id}/favorite`, method: 'DELETE', auth: 'required' }),
  getMyFavorites: (targetType: 'specimen' | 'article', page = 1, pageSize = 20) =>
    request<PaginatedData<any>>({
      url: '/user/favorites',
      params: { target_type: targetType, page, page_size: pageSize },
      auth: 'required',
    }),
  getBrowseHistory: (page = 1, pageSize = 20) =>
    request<PaginatedData<any>>({
      url: '/user/browse-history',
      params: { page, page_size: pageSize },
      auth: 'required',
    }),
  clearBrowseHistory: () =>
    request({ url: '/user/browse-history', method: 'DELETE', auth: 'required' }),
};

// 5. Visit Reservations (U-VIS-01..08)
export const visitApi = {
  getRules: () => request<any>({ url: '/visit/rules', auth: 'none' }),
  getAvailableDates: () => request<{ items: any[] }>({ url: '/visit/available-dates', auth: 'none' }),
  getTimeSlots: (date: string) =>
    request<{ items: any[] }>({ url: '/visit/time-slots', params: { date }, auth: 'none' }),
  createReservation: (data: Record<string, any>, idempotencyKey?: string) =>
    request<any>({
      url: '/visit/reservations',
      method: 'POST',
      data,
      auth: 'required',
      idempotencyKey: idempotencyKey || generateIdempotencyKey('vis'),
    }),
  getMyReservations: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/user/reservations', params, auth: 'required' }),
  getDetail: (id: number) =>
    request<any>({ url: `/visit/reservations/${id}`, auth: 'required' }),
  getStatus: (id: number) =>
    request<any>({ url: `/user/reservations/${id}/status`, auth: 'required' }),
  cancel: (id: number, cancel_reason?: string) =>
    request<any>({
      url: `/visit/reservations/${id}/cancel`,
      method: 'POST',
      data: cancel_reason ? { cancel_reason } : {},
      auth: 'required',
    }),
};

// 6. Specimen Borrowings (U-BRW-01..06)
export const borrowingApi = {
  create: (data: Record<string, any>, idempotencyKey?: string) =>
    request<any>({
      url: '/borrowings',
      method: 'POST',
      data,
      auth: 'required',
      idempotencyKey: idempotencyKey || generateIdempotencyKey('brw'),
    }),
  uploadAttachment: (borrowingId: number, filePath: string) =>
    uploadFile<any>({ url: `/borrowings/${borrowingId}/attachments`, filePath, name: 'file' }),
  deleteAttachment: (borrowingId: number, attachmentId: number) =>
    request({
      url: `/borrowings/${borrowingId}/attachments/${attachmentId}`,
      method: 'DELETE',
      auth: 'required',
    }),
  getMyList: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/user/borrowings', params, auth: 'required' }),
  getDetail: (id: number) =>
    request<any>({ url: `/borrowings/${id}`, auth: 'required' }),
  cancel: (id: number, cancel_reason?: string) =>
    request<any>({
      url: `/borrowings/${id}/cancel`,
      method: 'POST',
      data: cancel_reason ? { cancel_reason } : {},
      auth: 'required',
    }),
};

// 7. Science Articles (U-ART-01..05)
export const articleApi = {
  getCategories: () => request<{ items: any[] }>({ url: '/article-categories', auth: 'none' }),
  getList: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/articles', params, auth: 'none' }),
  getDetail: (id: number) =>
    request<any>({ url: `/articles/${id}`, auth: 'optional' }),
  favorite: (id: number) =>
    request({ url: `/articles/${id}/favorite`, method: 'POST', auth: 'required' }),
  unfavorite: (id: number) =>
    request({ url: `/articles/${id}/favorite`, method: 'DELETE', auth: 'required' }),
};

// 8. Science Activities (U-ACT-01..06)
export const activityApi = {
  getList: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/activities', params, auth: 'optional' }),
  getDetail: (id: number) =>
    request<any>({ url: `/activities/${id}`, auth: 'optional' }),
  register: (activityId: number, data: Record<string, any>, idempotencyKey?: string) =>
    request<any>({
      url: `/activities/${activityId}/register`,
      method: 'POST',
      data,
      auth: 'required',
      idempotencyKey: idempotencyKey || generateIdempotencyKey('act'),
    }),
  getMyRegistrations: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/user/activity-registrations', params, auth: 'required' }),
  getRegistrationDetail: (id: number) =>
    request<any>({ url: `/activity-registrations/${id}`, auth: 'required' }),
  cancelRegistration: (id: number, cancel_reason?: string) =>
    request<any>({
      url: `/activity-registrations/${id}/cancel`,
      method: 'POST',
      data: cancel_reason ? { cancel_reason } : {},
      auth: 'required',
    }),
};

// 9. Announcements (U-ANN-01..02)
export const announcementApi = {
  getList: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/announcements', params, auth: 'none' }),
  getDetail: (id: number) =>
    request<any>({ url: `/announcements/${id}`, auth: 'none' }),
};

// 10. Notifications (U-NOT-01..05)
export const notificationApi = {
  getList: (params?: Record<string, any>) =>
    request<PaginatedData<any>>({ url: '/notifications', params, auth: 'required' }),
  getDetail: (id: number) =>
    request<any>({ url: `/notifications/${id}`, auth: 'required' }),
  markRead: (id: number) =>
    request({ url: `/notifications/${id}/read`, method: 'POST', auth: 'required' }),
  markAllRead: () =>
    request({ url: '/notifications/read-all', method: 'POST', auth: 'required' }),
  getUnreadCount: () =>
    request<{ unread_count: number }>({ url: '/notifications/unread-count', auth: 'required', silentError: true }),
};
