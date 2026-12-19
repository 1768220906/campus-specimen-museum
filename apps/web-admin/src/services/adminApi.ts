import type { AxiosRequestConfig } from 'axios';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../lib/http';
import { generateIdempotencyKey } from '../lib/utils';

/* ==================================================================
 * Shared API types
 * ================================================================== */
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

export interface PaginationParams {
  page?: number;
  page_size?: number;
}

export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue>;

type RequestConfig = Omit<AxiosRequestConfig, 'url' | 'method' | 'data'>;

function idempotencyConfig(key?: string): RequestConfig {
  return {
    headers: {
      'X-Idempotency-Key': key ?? generateIdempotencyKey('wa'),
    },
  };
}

/* ==================================================================
 * Auth (A-AUTH-01..04)
 * ================================================================== */
export interface AdminRole {
  id?: number;
  code: string;
  name: string;
}

export interface LoginAdmin {
  id: number;
  name: string;
  username: string;
  must_change_password: boolean;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface LoginResult {
  token: string;
  token_type: string;
  expires_at: string;
  admin: LoginAdmin;
  roles: AdminRole[];
  permissions: string[];
}

export interface CurrentAdmin {
  id: number;
  username: string;
  name: string;
  phone?: string | null;
  status?: 'active' | 'disabled';
  must_change_password: boolean;
  roles: AdminRole[];
  permissions: string[];
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
  new_password_confirmation: string;
}

export interface ChangePasswordResult {
  password_changed: boolean;
  other_tokens_revoked: number;
}

/* ==================================================================
 * RBAC — Admin users, roles, permissions (A-RBAC-01..11)
 * ================================================================== */
export type AccountStatus = 'active' | 'disabled';

export interface AdminUserItem {
  id: number;
  username: string;
  name: string;
  phone?: string | null;
  roles: Array<{ id?: number; code?: string; name: string }>;
  status: AccountStatus;
  last_login_at?: string | null;
  must_change_password?: boolean;
}

export interface AdminUserDetail extends AdminUserItem {
  must_change_password: boolean;
}

export interface AdminUserListParams extends PaginationParams {
  keyword?: string;
  status?: AccountStatus;
  role_id?: number;
}

export interface CreateAdminUserPayload {
  username: string;
  name: string;
  password: string;
  phone?: string;
  role_ids: number[];
}

export interface CreateAdminUserResult {
  id: number;
  username: string;
  name: string;
  status: AccountStatus;
  must_change_password: boolean;
  role_ids: number[];
}

export interface UpdateAdminUserPayload {
  username?: string;
  name?: string;
  phone?: string;
}

export interface UpdateAdminUserResult {
  id: number;
  username: string;
  name: string;
  phone?: string | null;
}

export interface UpdateStatusPayload {
  status: AccountStatus;
}

export interface AdminStatusResult {
  id: number;
  status: AccountStatus;
  tokens_revoked?: number;
}

export interface ResetPasswordPayload {
  initial_password: string;
}

export interface ResetPasswordResult {
  id: number;
  must_change_password: boolean;
  tokens_revoked: number;
}

export interface AssignRolesPayload {
  role_ids: number[];
}

export interface AssignRolesResult {
  admin_user_id?: number;
  id?: number;
  role_ids: number[];
  roles: AdminRole[];
}

export interface RoleItem {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  member_count?: number;
  permission_count?: number;
  sort_order?: number;
}

export interface PermissionItem {
  id: number;
  code: string;
  name: string;
  module: string;
  permission_type: 'menu' | 'action';
  description?: string | null;
  sort_order?: number;
}

export interface RoleDetail {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  member_count?: number;
  is_protected_core: boolean;
  permissions: PermissionItem[];
}

export interface UpdateRolePermissionsPayload {
  permission_ids: number[];
}

export interface UpdateRolePermissionsResult {
  role_id: number;
  permission_count: number;
  updated: boolean;
}

export interface PermissionListParams {
  module?: string;
  permission_type?: 'menu' | 'action';
}

/* ==================================================================
 * Mini program users (A-USR-01..04)
 * ================================================================== */
export type UserIdentityType = 'student' | 'teacher' | 'other_campus';

export interface MiniUserItem {
  id: number;
  nickname?: string | null;
  real_name: string;
  identity_type: UserIdentityType;
  identity_type_label?: string;
  college?: string | null;
  phone?: string | null;
  student_staff_no?: string | null;
  status: AccountStatus;
  created_at?: string;
}

export interface MiniUserListParams extends PaginationParams {
  keyword?: string;
  status?: AccountStatus;
  identity_type?: UserIdentityType;
}

export interface MiniUserDetail {
  id: number;
  nickname?: string | null;
  real_name: string;
  identity_type: UserIdentityType;
  identity_type_label?: string;
  phone?: string | null;
  student_staff_no?: string | null;
  college?: string | null;
  status: AccountStatus;
  registered_at?: string;
  stats?: {
    reservation_count: number;
    no_show_count: number;
    borrowing_count: number;
    registration_count: number;
  };
}

export interface UserStatusResult {
  id: number;
  status: AccountStatus;
  tokens_revoked?: number;
}

export type UserRecordType = 'reservation' | 'borrowing' | 'activity_registration';

export interface UserRecordsParams extends PaginationParams {
  type: UserRecordType;
  status?: string;
}

export interface UserRecordsResult {
  type: UserRecordType;
  items: Array<Record<string, unknown>>;
  pagination: PaginationMeta;
}

/* ==================================================================
 * System settings (A-CFG-01..02)
 * ================================================================== */
export interface SystemSettings {
  id: number;
  museum_name: string;
  museum_intro: string;
  opening_hours: string;
  closed_day_note: string | null;
  address: string;
  contact_phone: string;
  advance_booking_days: number;
  max_reservation_people: number;
  reminder_advance_hours: number;
}

export interface UpdateSystemSettingsPayload {
  museum_name: string;
  museum_intro: string;
  opening_hours: string;
  closed_day_note: string | null;
  address: string;
  contact_phone: string;
  advance_booking_days: number;
  max_reservation_people: number;
}

export interface UpdateSystemSettingsResult {
  id: number;
  advance_booking_days: number;
  max_reservation_people: number;
  updated: boolean;
}

/* ==================================================================
 * Public media upload (A-MEDIA-01)
 * ================================================================== */
export type MediaUsage = 'specimen_category' | 'article_cover' | 'activity_cover' | 'banner';

export interface UploadMediaResult {
  usage: MediaUsage;
  image_path: string;
  image_url: string;
  mime_type: string;
  file_size_bytes: number;
}

/* ==================================================================
 * Specimen categories (A-SCAT-01..05)
 * ================================================================== */
export interface SpecimenCategory {
  id: number;
  name: string;
  code: string;
  image_path?: string | null;
  image_url?: string | null;
  description?: string | null;
  sort_order: number;
  is_enabled: boolean;
  specimen_count?: number;
}

export interface SpecimenCategoryListParams extends PaginationParams {
  keyword?: string;
  is_enabled?: 0 | 1;
}

export interface CreateSpecimenCategoryPayload {
  name: string;
  code: string;
  image_path?: string;
  description?: string;
  sort_order?: number;
  is_enabled?: boolean;
}

export type UpdateSpecimenCategoryPayload = Partial<CreateSpecimenCategoryPayload>;

/* ==================================================================
 * Specimens & images (A-SP-01..09)
 * ================================================================== */
export type DisplayStatus = 'draft' | 'published' | 'offline';

export interface SpecimenListItem {
  id: number;
  specimen_code: string;
  name: string;
  scientific_name?: string | null;
  category_id: number;
  category_name?: string | null;
  storage_location?: string | null;
  total_quantity: number;
  available_quantity: number;
  display_status: DisplayStatus;
  display_status_label?: string;
  allow_borrow?: boolean;
  cover_url?: string | null;
}

export interface SpecimenListResult {
  summary: {
    total: number;
    published: number;
    draft: number;
    offline: number;
  };
  items: SpecimenListItem[];
  pagination: PaginationMeta;
}

export interface SpecimenListParams extends PaginationParams {
  keyword?: string;
  category_id?: number;
  display_status?: DisplayStatus;
  allow_borrow?: 0 | 1;
}

export interface SpecimenImage {
  id: number;
  image_url: string | null;
  image_path?: string | null;
  sort_order: number;
  is_cover: boolean;
}

export interface SpecimenDetail {
  id: number;
  specimen_code: string;
  category_id: number;
  category_name?: string | null;
  name: string;
  scientific_name?: string | null;
  aliases?: string | null;
  collection_location?: string | null;
  collection_date?: string | null;
  collector?: string | null;
  specimen_source?: string | null;
  morphology?: string | null;
  science_value?: string | null;
  popular_intro?: string | null;
  preservation_method?: string | null;
  storage_location?: string | null;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  allow_borrow: boolean;
  display_status: DisplayStatus;
  display_status_label?: string;
  images: SpecimenImage[];
}

export interface CreateSpecimenPayload {
  category_id: number;
  specimen_code: string;
  name: string;
  scientific_name?: string;
  aliases?: string;
  collection_location?: string;
  collection_date?: string;
  collector?: string;
  specimen_source?: string;
  morphology?: string;
  science_value?: string;
  popular_intro?: string;
  preservation_method?: string;
  storage_location?: string;
  allow_borrow?: boolean;
  display_status?: DisplayStatus;
  initial_quantity?: number;
}

export interface CreateSpecimenResult {
  id: number;
  specimen_code: string;
  name: string;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  display_status: DisplayStatus;
  inventory_operation_no?: string | null;
}

export type UpdateSpecimenPayload = Partial<
  Omit<CreateSpecimenPayload, 'specimen_code' | 'display_status' | 'initial_quantity'>
>;

export interface UpdateSpecimenStatusPayload {
  display_status: DisplayStatus;
}

export interface SpecimenStatusResult {
  id: number;
  display_status: DisplayStatus;
  display_status_label?: string;
}

export interface UpdateSpecimenImagesOrderPayload {
  images: Array<{ id: number; sort_order: number; is_cover: boolean }>;
}

export interface UploadSpecimenImagesResult {
  specimen_id: number;
  images: SpecimenImage[];
}

export interface UpdateImagesOrderResult {
  specimen_id: number;
  updated_count: number;
  cover_image_id: number | null;
}

/* ==================================================================
 * Inventory (A-INV-01..09)
 * ================================================================== */
export interface InventoryItem {
  specimen_id: number;
  specimen_code: string;
  name: string;
  category_name?: string | null;
  storage_location?: string | null;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
}

export interface InventoryListResult {
  summary: {
    total?: number;
    available: number;
    borrowed: number;
    abnormal_pending: number;
  };
  items: InventoryItem[];
  pagination: PaginationMeta;
}

export interface InventoryListParams extends PaginationParams {
  keyword?: string;
  category_id?: number;
}

export type BalanceType = 'total' | 'available' | 'borrowed' | 'abnormal_pending';

export interface InventoryLogItem {
  id?: number;
  operation_no: string;
  specimen_id?: number;
  specimen_code?: string;
  specimen_name?: string;
  balance_type: BalanceType | string;
  change_type?: string;
  quantity_delta: number;
  before_quantity?: number;
  after_quantity?: number;
  operator_name?: string | null;
  borrowing_id?: number | null;
  borrowing_return_id?: number | null;
  anomaly_id?: number | null;
  created_at?: string;
}

export interface InventoryDetail {
  specimen_id: number;
  specimen_code?: string;
  name?: string;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  invariant_ok: boolean;
  pending_anomaly_count: number;
  recent_logs: InventoryLogItem[];
}

export interface InventoryLogsParams extends PaginationParams {
  specimen_id?: number;
  change_type?: string;
  balance_type?: string;
  operation_no?: string;
  borrowing_id?: number;
  borrowing_return_id?: number;
  anomaly_id?: number;
  date_from?: string;
  date_to?: string;
}

export interface InventoryInboundPayload {
  specimen_id: number;
  quantity: number;
  storage_location?: string;
  reason: string;
}

export interface InventoryInboundResult {
  specimen_id: number;
  operation_no: string;
  quantity: number;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  logs_written: number;
}

export type AdjustmentType = 'increase' | 'decrease' | 'transfer_to_abnormal';

export interface InventoryAdjustPayload {
  specimen_id: number;
  adjustment_type: AdjustmentType;
  quantity: number;
  reason: string;
}

export interface InventoryAdjustResult {
  specimen_id: number;
  adjustment_type: AdjustmentType;
  quantity: number;
  operation_no: string;
  anomaly_no: string | null;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  logs_written: number;
}

export type AnomalyType = 'damaged' | 'lost';
export type AnomalyStatus = 'pending_repair' | 'repaired' | 'scrapped' | 'registered';
export type AnomalySourceType = 'borrow_return' | 'inventory_adjustment';

export interface InventoryAnomalyItem {
  id: number;
  anomaly_no: string;
  specimen_id: number;
  specimen_code?: string;
  specimen_name?: string;
  anomaly_type: AnomalyType;
  status: AnomalyStatus;
  status_label?: string;
  source_type?: AnomalySourceType;
  quantity: number;
  reason: string;
  borrowing_id?: number | null;
  borrowing_return_id?: number | null;
  created_by_name?: string | null;
  processed_by_name?: string | null;
  created_at?: string;
  processed_at?: string | null;
  processing_note?: string | null;
}

export interface InventoryAnomalyDetail extends InventoryAnomalyItem {
  inventory_logs: Array<Record<string, unknown>>;
}

export interface InventoryAnomalyListParams extends PaginationParams {
  specimen_id?: number;
  anomaly_type?: AnomalyType;
  status?: AnomalyStatus;
  source_type?: AnomalySourceType;
}

export interface AnomalyProcessPayload {
  processing_note: string;
}

export interface AnomalyProcessResult {
  anomaly_id: number;
  status: AnomalyStatus;
  quantity: number;
  operation_no: string;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  logs_written: number;
}

/* ==================================================================
 * Visit reservations, time slots & closed dates (A-VIS-01..13)
 * ================================================================== */
export type VisitReservationStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export interface VisitReservationItem {
  id: number;
  reservation_no: string;
  visit_date: string;
  slot_name: string;
  slot_start_time?: string;
  slot_end_time?: string;
  party_size: number;
  contact_name: string;
  contact_phone: string;
  visit_note?: string | null;
  status: VisitReservationStatus;
  status_label?: string;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  arrival_result?: 'attended' | 'no_show' | null;
  arrival_result_label?: string | null;
  actual_attendee_count?: number | null;
  checked_in_at?: string | null;
  created_at?: string;
}

export interface VisitReservationListParams extends PaginationParams {
  status?: VisitReservationStatus;
  visit_date_from?: string;
  visit_date_to?: string;
  keyword?: string;
}

export interface VisitReservationActionResult {
  id: number;
  status: VisitReservationStatus;
  status_label?: string;
  reviewed_at?: string;
  quota_released?: number | boolean;
  cancelled_by?: string;
  arrival_result?: 'attended' | 'no_show';
  arrival_result_label?: string;
  actual_attendee_count?: number;
  party_size?: number;
}

export interface ReservationReviewApprovePayload {
  review_note?: string;
}

export interface ReservationReviewRejectPayload {
  review_note: string;
}

export interface ReservationCancelPayload {
  cancel_reason: string;
}

export interface ReservationArrivalCheckPayload {
  arrival_result: 'attended' | 'no_show';
  actual_attendee_count: number;
  checkin_note?: string;
}

export interface VisitTimeSlot {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  capacity: number;
  description?: string | null;
  sort_order: number;
  is_enabled: boolean;
}

export interface VisitTimeSlotListParams extends PaginationParams {
  is_enabled?: 0 | 1;
}

export interface CreateVisitTimeSlotPayload {
  name: string;
  start_time: string;
  end_time: string;
  capacity: number;
  description?: string;
  sort_order?: number;
  is_enabled?: boolean;
}

export type UpdateVisitTimeSlotPayload = Partial<
  Omit<CreateVisitTimeSlotPayload, 'is_enabled'>
>;

export interface VisitTimeSlotStatusPayload {
  is_enabled: boolean;
}

export interface VisitClosedDate {
  id: number;
  closed_date: string;
  reason: string;
  created_at?: string;
  deleted_at?: string | null;
}

export interface VisitClosedDateListParams extends PaginationParams {
  date_from?: string;
  date_to?: string;
  include_deleted?: 0 | 1;
}

export interface CreateVisitClosedDatePayload {
  closed_date: string;
  reason: string;
}

/* ==================================================================
 * Borrowings (A-BRW-01..08)
 * ================================================================== */
export type BorrowingStatus =
  | 'pending_review'
  | 'pending_lend'
  | 'borrowed'
  | 'partially_returned'
  | 'returned'
  | 'rejected'
  | 'cancelled';

export interface BorrowingItem {
  id: number;
  borrowing_no: string;
  specimen_name: string;
  specimen_code: string;
  applicant_name: string;
  request_quantity: number;
  actual_quantity: number;
  remaining_quantity: number;
  status: BorrowingStatus;
  status_label?: string;
  is_overdue: boolean;
  expected_return_date: string;
  created_at?: string;
}

export interface BorrowingListParams extends PaginationParams {
  status?: BorrowingStatus;
  overdue?: 0 | 1;
  keyword?: string;
}

export interface BorrowingDetail {
  id: number;
  borrowing_no: string;
  status: BorrowingStatus;
  status_label?: string;
  is_overdue: boolean;
  request_quantity: number;
  actual_quantity: number;
  returned_quantity?: number;
  remaining_quantity: number;
  specimen: { id: number; name: string; specimen_code?: string };
  applicant?: Record<string, unknown>;
  purpose?: string | null;
  expected_return_date?: string;
  contact_name?: string | null;
  contact_phone?: string | null;
  lend?: {
    actual_quantity: number;
    lent_at: string;
    operator_name?: string;
    remark?: string | null;
  } | null;
  returns?: Array<Record<string, unknown>>;
  attachments?: Array<{
    id: number;
    original_name?: string;
    mime_type?: string;
    file_size_bytes?: number;
    created_at?: string;
  }>;
  anomalies?: Array<Record<string, unknown>>;
  inventory_logs?: Array<Record<string, unknown>>;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  created_at?: string;
}

export interface BorrowingAttachment {
  id: number;
  original_name: string;
  mime_type: string;
  file_size_bytes: number;
  download_url: string;
  expires_in: number;
}

export interface BorrowingReviewApprovePayload {
  review_note?: string;
}

export interface BorrowingReviewRejectPayload {
  review_note: string;
}

export interface BorrowingCancelPayload {
  cancel_reason: string;
}

export interface BorrowingApproveResult {
  id: number;
  status: BorrowingStatus;
  status_label?: string;
  stock_deducted?: boolean;
  reviewed_at?: string;
}

export interface BorrowingLendPayload {
  actual_quantity: number;
  lent_at: string;
  remark?: string;
}

export interface BorrowingLendResult {
  borrowing_id: number;
  lend_id: number;
  actual_quantity: number;
  status: BorrowingStatus;
  status_label?: string;
  operation_no: string;
  total_quantity: number;
  available_quantity: number;
  borrowed_quantity: number;
  abnormal_pending_quantity: number;
  logs_written: number;
}

export interface BorrowingReturnPayload {
  good_quantity: number;
  damaged_quantity: number;
  lost_quantity: number;
  returned_at: string;
  anomaly_note?: string;
}

export interface BorrowingReturnResult {
  borrowing_id: number;
  return_id: number;
  good_quantity: number;
  damaged_quantity: number;
  lost_quantity: number;
  remaining_quantity: number;
  status: BorrowingStatus;
  status_label?: string;
  anomaly_ids: number[];
  operation_nos: string[];
  stock: {
    total_quantity: number;
    available_quantity: number;
    borrowed_quantity: number;
    abnormal_pending_quantity: number;
  };
}

/* ==================================================================
 * Science article categories & articles (A-ART-01..11)
 * ================================================================== */
export interface ArticleCategory {
  id: number;
  name: string;
  sort_order: number;
  is_enabled: boolean;
  article_count?: number;
}

export interface ArticleCategoryListParams extends PaginationParams {
  keyword?: string;
  is_enabled?: 0 | 1;
}

export interface CreateArticleCategoryPayload {
  name: string;
  sort_order?: number;
  is_enabled?: boolean;
}

export type UpdateArticleCategoryPayload = Partial<CreateArticleCategoryPayload>;

export type ArticleStatus = 'draft' | 'published' | 'offline';

export interface ArticleItem {
  id: number;
  title: string;
  category_id?: number;
  category_name?: string | null;
  author: string;
  summary?: string | null;
  cover_image_path?: string | null;
  cover_image_url?: string | null;
  status: ArticleStatus;
  status_label?: string;
  is_pinned: boolean;
  view_count: number;
  favorite_count?: number;
  published_at: string | null;
  created_at?: string;
}

export interface ArticleListParams extends PaginationParams {
  keyword?: string;
  category_id?: number;
  status?: ArticleStatus;
  is_pinned?: 0 | 1;
}

export interface ArticleDetail extends ArticleItem {
  content: string;
}

export interface CreateArticlePayload {
  category_id: number;
  title: string;
  content: string;
  author: string;
  cover_image_path?: string;
  summary?: string;
  status?: ArticleStatus;
  is_pinned?: boolean;
  published_at?: string;
}

export type UpdateArticlePayload = Partial<
  Omit<CreateArticlePayload, 'status' | 'published_at'>
>;

export interface UpdateArticleStatusPayload {
  status: ArticleStatus;
  published_at?: string;
}

export interface ArticleEngagement {
  article_id: number;
  view_count: number;
  favorite_count: number;
  items?: Array<{ user_id: number; nickname?: string; favorited_at?: string }>;
  pagination?: PaginationMeta;
}

/* ==================================================================
 * Science activities & registrations (A-ACT-01..11)
 * ================================================================== */
export type ActivityCategory = 'specimen_making' | 'lecture' | 'campus_tour' | 'other';
export type ActivityPublishStatus = 'draft' | 'published' | 'offline';
export type ActivityDisplayStatus =
  | 'not_started'
  | 'registration_open'
  | 'registration_closed'
  | 'ongoing'
  | 'ended';
export type ActivityRegistrationStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'attended'
  | 'no_show';

export interface ActivityItem {
  id: number;
  title: string;
  category: ActivityCategory;
  cover_image_path?: string | null;
  cover_image_url?: string | null;
  start_at?: string;
  end_at?: string;
  location?: string;
  registration_start_at?: string;
  registration_end_at?: string;
  publish_status: ActivityPublishStatus;
  display_status: ActivityDisplayStatus;
  capacity: number;
  occupied_count: number;
  remaining_count: number;
}

export interface ActivityDetail extends ActivityItem {
  intro?: string | null;
  notice?: string | null;
  requires_review: boolean;
  speaker?: string | null;
}

export interface ActivityListParams extends PaginationParams {
  keyword?: string;
  category?: ActivityCategory;
  publish_status?: ActivityPublishStatus;
  display_status?: ActivityDisplayStatus;
}

export interface CreateActivityPayload {
  title: string;
  category: ActivityCategory;
  start_at: string;
  end_at: string;
  location: string;
  registration_start_at: string;
  registration_end_at: string;
  capacity: number;
  cover_image_path?: string;
  intro?: string;
  notice?: string;
  requires_review?: boolean;
  speaker?: string;
  publish_status?: ActivityPublishStatus;
}

export type UpdateActivityPayload = Partial<Omit<CreateActivityPayload, 'publish_status'>>;

export interface UpdateActivityStatusPayload {
  publish_status: ActivityPublishStatus;
}

export interface ActivityRegistrationsSummary {
  registration_total: number;
  pending_review: number;
  approved: number;
  rejected: number;
  cancelled: number;
  attended: number;
  no_show: number;
  occupied: number;
  remaining: number;
}

export interface ActivityRegistrationItem {
  id: number;
  user_id: number;
  user_name: string;
  student_staff_no?: string | null;
  phone?: string | null;
  registered_at?: string;
  status: ActivityRegistrationStatus;
  status_label?: string;
  attendance_note?: string | null;
  attended_at?: string | null;
}

export interface ActivityRegistrationsParams extends PaginationParams {
  status?: ActivityRegistrationStatus;
  keyword?: string;
}

export interface ActivityRegistrationsResult {
  summary: ActivityRegistrationsSummary;
  items: ActivityRegistrationItem[];
  pagination: PaginationMeta;
}

export interface ActivityRegistrationReviewPayload {
  review_note?: string;
}

export interface ActivityRegistrationRejectPayload {
  review_note: string;
}

export interface ActivityRegistrationCancelPayload {
  cancel_reason: string;
}

export interface ActivityAttendancePayload {
  result: 'attended' | 'no_show';
  attendance_note?: string;
}

/* ==================================================================
 * Announcements (A-ANN-01..06)
 * ================================================================== */
export type AnnouncementCategory =
  | 'open_notice'
  | 'visit_notice'
  | 'activity_notice'
  | 'closure_notice'
  | 'other_notice';
export type AnnouncementStatus = 'draft' | 'published' | 'withdrawn';

export interface AnnouncementItem {
  id: number;
  title: string;
  category: AnnouncementCategory;
  publisher?: string;
  is_pinned: boolean;
  view_count: number;
  status: AnnouncementStatus;
  published_at: string | null;
  content?: string;
  created_at?: string;
}

export interface AnnouncementListParams extends PaginationParams {
  category?: AnnouncementCategory;
  status?: AnnouncementStatus;
  keyword?: string;
}

export interface CreateAnnouncementPayload {
  title: string;
  category: AnnouncementCategory;
  content: string;
  publisher: string;
  is_pinned?: boolean;
  status?: AnnouncementStatus;
  published_at?: string;
}

export type UpdateAnnouncementPayload = Partial<
  Pick<CreateAnnouncementPayload, 'title' | 'category' | 'content' | 'publisher' | 'is_pinned'>
>;

export interface UpdateAnnouncementStatusPayload {
  status: AnnouncementStatus;
  published_at?: string;
}

/* ==================================================================
 * Banners (A-BAN-01..06)
 * ================================================================== */
export type BannerTargetType = 'none' | 'announcement' | 'activity' | 'article' | 'specimen';

export interface BannerItem {
  id: number;
  title: string;
  image_path?: string;
  image_url?: string | null;
  target_type: BannerTargetType;
  target_id: number | null;
  target_summary?: string | null;
  sort_order: number;
  is_enabled: boolean;
}

export interface BannerListParams extends PaginationParams {
  is_enabled?: 0 | 1;
  target_type?: BannerTargetType;
}

export interface CreateBannerPayload {
  title: string;
  image_path: string;
  target_type: BannerTargetType;
  target_id?: number;
  sort_order?: number;
  is_enabled?: boolean;
}

export interface UpdateBannerPayload {
  title?: string;
  image_path?: string;
  target_type?: BannerTargetType;
  target_id?: number | null;
  sort_order?: number;
}

export interface BannerSortPayload {
  items: Array<{ id: number; sort_order: number }>;
}

export interface BannerStatusPayload {
  is_enabled: boolean;
}

/* ==================================================================
 * Notifications (read-only, A-NOT-01..03)
 * ================================================================== */
export interface NotificationItem {
  id: number;
  user_id: number;
  notification_type: string;
  business_type?: string | null;
  business_id?: number | null;
  title: string;
  content?: string;
  target_exists?: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListParams extends PaginationParams {
  user_id?: number;
  notification_type?: string;
  business_type?: string;
  read_status?: 'unread' | 'read' | 'all';
  date_from?: string;
  date_to?: string;
}

export interface NotificationStatsParams {
  date_from?: string;
  date_to?: string;
}

export interface NotificationStats {
  total: number;
  read: number;
  unread: number;
  by_type: Array<{ notification_type: string; count: number }>;
}

/* ==================================================================
 * Operation logs (read-only, A-LOG-01..02)
 * ================================================================== */
export interface OperationLogItem {
  id: number;
  event_type: string;
  actor_account?: string | null;
  actor_name?: string | null;
  actor_roles?: string | null;
  module?: string;
  action?: string;
  target_type?: string | null;
  target_id?: number | null;
  summary: string;
  detail?: unknown;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
}

export interface OperationLogListParams extends PaginationParams {
  admin_user_id?: number;
  module?: string;
  action?: string;
  event_type?: string;
  date_from?: string;
  date_to?: string;
  keyword?: string;
}

/* ==================================================================
 * Dashboard & statistics (A-STAT-01..02)
 * ================================================================== */
export interface DashboardOverview {
  specimen_total: number;
  specimen_published: number;
  category_count: number;
  inventory: {
    total_quantity: number;
    available_quantity: number;
    borrowed_quantity: number;
    abnormal_pending_quantity: number;
  };
  pending_reservations: number;
  reservation_people_total: number;
  borrowing_application_count: number;
  borrowing_application_quantity: number;
  actual_lent_quantity: number;
  borrow_quantity: number;
  current_borrowed_quantity: number;
  pending_borrowings: number;
  active_borrowings: number;
  overdue_borrowings: number;
  pending_inventory_anomalies: number;
  pending_activity_registrations: number;
  today_visits: number;
  article_count: number;
  activity_count: number;
  registered_user_count: number;
  unread_notifications: number;
  recent_notifications: number;
}

export interface StatisticsParams {
  date_from?: string;
  date_to?: string;
}

export interface DashboardStatistics {
  date_from: string;
  date_to: string;
  reservations: {
    total_count: number;
    approved_count: number;
    visited_count: number;
    cancelled_count: number;
    total_party_size: number;
    total_actual_visitors: number;
  };
  borrowings: {
    application_count: number;
    application_quantity: number;
    actual_lent_quantity: number;
    borrow_quantity: number;
    overdue_count: number;
    returned_count: number;
  };
  activities: {
    registration_count: number;
    approved_count: number;
    attended_count: number;
    no_show_count: number;
  };
  engagement: {
    specimen_view_count: number;
    specimen_favorite_count: number;
    article_view_count: number;
    article_favorite_count: number;
  };
}

/* ==================================================================
 * Typed Admin API client — 107 endpoints matching routes/admin.php
 * ================================================================== */
export const adminApi = {
  /* A-AUTH-01..04 (4) */
  auth: {
    login: (payload: LoginPayload) => apiPost<LoginResult>('/auth/login', payload),
    logout: () => apiPost<{ logged_out: boolean }>('/auth/logout'),
    me: () => apiGet<CurrentAdmin>('/auth/me'),
    changePassword: (payload: ChangePasswordPayload) =>
      apiPut<ChangePasswordResult>('/auth/password', payload),
  },

  /* A-RBAC-01..11 (11) */
  rbac: {
    listAdminUsers: (params?: AdminUserListParams) =>
      apiGet<PaginatedData<AdminUserItem>>('/admin-users', { params }),
    getAdminUser: (id: number) => apiGet<AdminUserDetail>(`/admin-users/${id}`),
    createAdminUser: (payload: CreateAdminUserPayload) =>
      apiPost<CreateAdminUserResult>('/admin-users', payload),
    updateAdminUser: (id: number, payload: UpdateAdminUserPayload) =>
      apiPatch<UpdateAdminUserResult>(`/admin-users/${id}`, payload),
    updateAdminUserStatus: (id: number, payload: UpdateStatusPayload) =>
      apiPatch<AdminStatusResult>(`/admin-users/${id}/status`, payload),
    resetAdminUserPassword: (id: number, payload: ResetPasswordPayload) =>
      apiPost<ResetPasswordResult>(`/admin-users/${id}/reset-password`, payload),
    assignAdminUserRoles: (id: number, payload: AssignRolesPayload) =>
      apiPut<AssignRolesResult>(`/admin-users/${id}/roles`, payload),
    listRoles: () => apiGet<{ items: RoleItem[] }>('/roles'),
    getRole: (id: number) => apiGet<RoleDetail>(`/roles/${id}`),
    updateRolePermissions: (id: number, payload: UpdateRolePermissionsPayload) =>
      apiPut<UpdateRolePermissionsResult>(`/roles/${id}/permissions`, payload),
    listPermissions: (params?: PermissionListParams) =>
      apiGet<{ items: PermissionItem[] }>('/permissions', { params }),
  },

  /* A-USR-01..04 (4) */
  users: {
    list: (params?: MiniUserListParams) =>
      apiGet<PaginatedData<MiniUserItem>>('/users', { params }),
    get: (id: number) => apiGet<MiniUserDetail>(`/users/${id}`),
    updateStatus: (id: number, payload: UpdateStatusPayload) =>
      apiPatch<UserStatusResult>(`/users/${id}/status`, payload),
    records: (id: number, params: UserRecordsParams) =>
      apiGet<UserRecordsResult>(`/users/${id}/records`, { params }),
  },

  /* A-CFG-01..02 (2) */
  systemSettings: {
    get: () => apiGet<SystemSettings>('/system-settings'),
    update: (payload: UpdateSystemSettingsPayload) =>
      apiPut<UpdateSystemSettingsResult>('/system-settings', payload),
  },

  /* A-MEDIA-01 (1) */
  media: {
    uploadImage: (file: File, usage: MediaUsage, onUploadProgress?: RequestConfig['onUploadProgress']) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('usage', usage);
      return apiPost<UploadMediaResult>('/media/images', formData, {
        onUploadProgress,
      });
    },
  },

  /* A-SCAT-01..05 (5) */
  specimenCategories: {
    list: (params?: SpecimenCategoryListParams) =>
      apiGet<PaginatedData<SpecimenCategory>>('/specimen-categories', { params }),
    get: (id: number) => apiGet<SpecimenCategory>(`/specimen-categories/${id}`),
    create: (payload: CreateSpecimenCategoryPayload) =>
      apiPost<SpecimenCategory>('/specimen-categories', payload),
    update: (id: number, payload: UpdateSpecimenCategoryPayload) =>
      apiPatch<SpecimenCategory>(`/specimen-categories/${id}`, payload),
    remove: (id: number) =>
      apiDelete<{ id: number; deleted: boolean }>(`/specimen-categories/${id}`),
  },

  /* A-SP-01..09 (9) */
  specimens: {
    list: (params?: SpecimenListParams) =>
      apiGet<SpecimenListResult>('/specimens', { params }),
    get: (id: number) => apiGet<SpecimenDetail>(`/specimens/${id}`),
    create: (payload: CreateSpecimenPayload) =>
      apiPost<CreateSpecimenResult>('/specimens', payload),
    update: (id: number, payload: UpdateSpecimenPayload) =>
      apiPatch<{ id: number; updated: boolean }>(`/specimens/${id}`, payload),
    updateStatus: (id: number, payload: UpdateSpecimenStatusPayload) =>
      apiPatch<SpecimenStatusResult>(`/specimens/${id}/status`, payload),
    remove: (id: number) =>
      apiDelete<{ id: number; deleted: boolean; history_preserved: boolean }>(`/specimens/${id}`),
    uploadImages: (id: number, files: File[], onUploadProgress?: RequestConfig['onUploadProgress']) => {
      const formData = new FormData();
      files.forEach((file) => formData.append('images[]', file));
      return apiPost<UploadSpecimenImagesResult>(`/specimens/${id}/images`, formData, {
        onUploadProgress,
      });
    },
    updateImagesOrder: (id: number, payload: UpdateSpecimenImagesOrderPayload) =>
      apiPut<UpdateImagesOrderResult>(`/specimens/${id}/images/order`, payload),
    removeImage: (id: number, imageId: number) =>
      apiDelete<{ specimen_id: number; image_id: number; deleted: boolean }>(
        `/specimens/${id}/images/${imageId}`,
      ),
  },

  /* A-INV-01..09 (9) */
  inventory: {
    list: (params?: InventoryListParams) =>
      apiGet<InventoryListResult>('/inventory', { params }),
    logs: (params?: InventoryLogsParams) =>
      apiGet<PaginatedData<InventoryLogItem>>('/inventory/logs', { params }),
    anomalies: (params?: InventoryAnomalyListParams) =>
      apiGet<PaginatedData<InventoryAnomalyItem>>('/inventory/anomalies', { params }),
    getAnomaly: (id: number) =>
      apiGet<InventoryAnomalyDetail>(`/inventory/anomalies/${id}`),
    repairAnomaly: (id: number, payload: AnomalyProcessPayload, idempotencyKey?: string) =>
      apiPost<AnomalyProcessResult>(
        `/inventory/anomalies/${id}/repair-complete`,
        payload,
        idempotencyConfig(idempotencyKey),
      ),
    scrapAnomaly: (id: number, payload: AnomalyProcessPayload, idempotencyKey?: string) =>
      apiPost<AnomalyProcessResult>(
        `/inventory/anomalies/${id}/scrap-writeoff`,
        payload,
        idempotencyConfig(idempotencyKey),
      ),
    inbound: (payload: InventoryInboundPayload, idempotencyKey?: string) =>
      apiPost<InventoryInboundResult>(
        '/inventory/inbound',
        payload,
        idempotencyConfig(idempotencyKey),
      ),
    adjust: (payload: InventoryAdjustPayload, idempotencyKey?: string) =>
      apiPost<InventoryAdjustResult>(
        '/inventory/adjustments',
        payload,
        idempotencyConfig(idempotencyKey),
      ),
    get: (specimenId: number) => apiGet<InventoryDetail>(`/inventory/${specimenId}`),
  },

  /* A-VIS-01..13 (13) */
  visitReservations: {
    list: (params?: VisitReservationListParams) =>
      apiGet<PaginatedData<VisitReservationItem>>('/visit-reservations', { params }),
    get: (id: number) => apiGet<VisitReservationItem>(`/visit-reservations/${id}`),
    approve: (id: number, payload?: ReservationReviewApprovePayload) =>
      apiPost<VisitReservationActionResult>(`/visit-reservations/${id}/approve`, payload ?? {}),
    reject: (id: number, payload: ReservationReviewRejectPayload) =>
      apiPost<VisitReservationActionResult>(`/visit-reservations/${id}/reject`, payload),
    cancel: (id: number, payload: ReservationCancelPayload) =>
      apiPost<VisitReservationActionResult>(`/visit-reservations/${id}/cancel`, payload),
    arrivalCheck: (id: number, payload: ReservationArrivalCheckPayload) =>
      apiPost<VisitReservationActionResult>(`/visit-reservations/${id}/arrival-check`, payload),
    listTimeSlots: (params?: VisitTimeSlotListParams) =>
      apiGet<PaginatedData<VisitTimeSlot>>('/visit-time-slots', { params }),
    createTimeSlot: (payload: CreateVisitTimeSlotPayload) =>
      apiPost<VisitTimeSlot>('/visit-time-slots', payload),
    updateTimeSlot: (id: number, payload: UpdateVisitTimeSlotPayload) =>
      apiPatch<VisitTimeSlot & { updated?: boolean }>(`/visit-time-slots/${id}`, payload),
    updateTimeSlotStatus: (id: number, payload: VisitTimeSlotStatusPayload) =>
      apiPatch<{ id: number; is_enabled: boolean }>(`/visit-time-slots/${id}/status`, payload),
    listClosedDates: (params?: VisitClosedDateListParams) =>
      apiGet<PaginatedData<VisitClosedDate>>('/visit-closed-dates', { params }),
    createClosedDate: (payload: CreateVisitClosedDatePayload) =>
      apiPost<VisitClosedDate>('/visit-closed-dates', payload),
    deleteClosedDate: (id: number) =>
      apiDelete<{ id: number; closed_date?: string; deleted: boolean }>(`/visit-closed-dates/${id}`),
  },

  /* A-BRW-01..08 (8) */
  borrowings: {
    list: (params?: BorrowingListParams) =>
      apiGet<PaginatedData<BorrowingItem>>('/borrowings', { params }),
    get: (id: number) => apiGet<BorrowingDetail>(`/borrowings/${id}`),
    getAttachment: (id: number, attachmentId: number) =>
      apiGet<BorrowingAttachment>(`/borrowings/${id}/attachments/${attachmentId}`),
    approve: (id: number, payload?: BorrowingReviewApprovePayload) =>
      apiPost<BorrowingApproveResult>(`/borrowings/${id}/approve`, payload ?? {}),
    reject: (id: number, payload: BorrowingReviewRejectPayload) =>
      apiPost<{ id: number; status: BorrowingStatus; status_label?: string }>(
        `/borrowings/${id}/reject`,
        payload,
      ),
    cancel: (id: number, payload: BorrowingCancelPayload) =>
      apiPost<{ id: number; status: BorrowingStatus; status_label?: string; stock_changed?: boolean }>(
        `/borrowings/${id}/cancel`,
        payload,
      ),
    lend: (id: number, payload: BorrowingLendPayload, idempotencyKey?: string) =>
      apiPost<BorrowingLendResult>(
        `/borrowings/${id}/lend`,
        payload,
        idempotencyConfig(idempotencyKey),
      ),
    acceptReturn: (id: number, payload: BorrowingReturnPayload, idempotencyKey?: string) =>
      apiPost<BorrowingReturnResult>(
        `/borrowings/${id}/returns`,
        payload,
        idempotencyConfig(idempotencyKey),
      ),
  },

  /* A-ART-01..04 (4) */
  articleCategories: {
    list: (params?: ArticleCategoryListParams) =>
      apiGet<PaginatedData<ArticleCategory>>('/article-categories', { params }),
    create: (payload: CreateArticleCategoryPayload) =>
      apiPost<ArticleCategory>('/article-categories', payload),
    update: (id: number, payload: UpdateArticleCategoryPayload) =>
      apiPatch<ArticleCategory>(`/article-categories/${id}`, payload),
    remove: (id: number) =>
      apiDelete<{ id: number; deleted: boolean }>(`/article-categories/${id}`),
  },

  /* A-ART-05..11 (7) */
  articles: {
    list: (params?: ArticleListParams) =>
      apiGet<PaginatedData<ArticleItem>>('/articles', { params }),
    get: (id: number) => apiGet<ArticleDetail>(`/articles/${id}`),
    create: (payload: CreateArticlePayload) =>
      apiPost<{ id: number; title?: string; status?: ArticleStatus; published_at?: string | null }>(
        '/articles',
        payload,
      ),
    update: (id: number, payload: UpdateArticlePayload) =>
      apiPatch<{ id: number; updated: boolean; title?: string }>(`/articles/${id}`, payload),
    updateStatus: (id: number, payload: UpdateArticleStatusPayload) =>
      apiPatch<{ id: number; status: ArticleStatus; published_at?: string | null }>(
        `/articles/${id}/status`,
        payload,
      ),
    remove: (id: number) =>
      apiDelete<{ id: number; deleted: boolean; history_preserved?: boolean }>(`/articles/${id}`),
    getEngagement: (id: number, params?: PaginationParams) =>
      apiGet<ArticleEngagement>(`/articles/${id}/engagement`, { params }),
  },

  /* A-ACT-01..11 (11) */
  activities: {
    list: (params?: ActivityListParams) =>
      apiGet<PaginatedData<ActivityItem>>('/activities', { params }),
    get: (id: number) => apiGet<ActivityDetail>(`/activities/${id}`),
    create: (payload: CreateActivityPayload) =>
      apiPost<{
        id: number;
        title?: string;
        publish_status?: ActivityPublishStatus;
        capacity?: number;
        requires_review?: boolean;
      }>('/activities', payload),
    update: (id: number, payload: UpdateActivityPayload) =>
      apiPatch<{ id: number; capacity?: number; occupied_count?: number; updated: boolean }>(
        `/activities/${id}`,
        payload,
      ),
    updateStatus: (id: number, payload: UpdateActivityStatusPayload) =>
      apiPatch<{ id: number; publish_status: ActivityPublishStatus; display_status?: ActivityDisplayStatus }>(
        `/activities/${id}/status`,
        payload,
      ),
    remove: (id: number) =>
      apiDelete<{ id: number; deleted: boolean; registrations_preserved?: boolean }>(
        `/activities/${id}`,
      ),
    listRegistrations: (id: number, params?: ActivityRegistrationsParams) =>
      apiGet<ActivityRegistrationsResult>(`/activities/${id}/registrations`, { params }),
    approveRegistration: (id: number, payload?: ActivityRegistrationReviewPayload) =>
      apiPost<{ id: number; status: ActivityRegistrationStatus; status_label?: string; occupied_count?: number }>(
        `/activity-registrations/${id}/approve`,
        payload ?? {},
      ),
    rejectRegistration: (id: number, payload: ActivityRegistrationRejectPayload) =>
      apiPost<{
        id: number;
        status: ActivityRegistrationStatus;
        status_label?: string;
        occupied_count?: number;
        quota_released?: boolean;
      }>(`/activity-registrations/${id}/reject`, payload),
    cancelRegistration: (id: number, payload: ActivityRegistrationCancelPayload) =>
      apiPost<{ id: number; status: ActivityRegistrationStatus; status_label?: string; quota_released?: boolean }>(
        `/activity-registrations/${id}/cancel`,
        payload,
      ),
    recordAttendance: (id: number, payload: ActivityAttendancePayload) =>
      apiPost<{
        id: number;
        status: ActivityRegistrationStatus;
        status_label?: string;
        attendance_recorded_at?: string;
      }>(`/activity-registrations/${id}/attendance`, payload),
  },

  /* A-ANN-01..06 (6) */
  announcements: {
    list: (params?: AnnouncementListParams) =>
      apiGet<PaginatedData<AnnouncementItem>>('/announcements', { params }),
    get: (id: number) => apiGet<AnnouncementItem>(`/announcements/${id}`),
    create: (payload: CreateAnnouncementPayload) =>
      apiPost<{ id: number; title?: string; status?: AnnouncementStatus; published_at?: string | null }>(
        '/announcements',
        payload,
      ),
    update: (id: number, payload: UpdateAnnouncementPayload) =>
      apiPatch<{ id: number; title?: string; is_pinned?: boolean; updated: boolean }>(
        `/announcements/${id}`,
        payload,
      ),
    updateStatus: (id: number, payload: UpdateAnnouncementStatusPayload) =>
      apiPatch<{ id: number; status: AnnouncementStatus; published_at?: string | null }>(
        `/announcements/${id}/status`,
        payload,
      ),
    remove: (id: number) => apiDelete<{ id: number; deleted: boolean }>(`/announcements/${id}`),
  },

  /* A-BAN-01..06 (6) */
  banners: {
    list: (params?: BannerListParams) =>
      apiGet<PaginatedData<BannerItem>>('/banners', { params }),
    create: (payload: CreateBannerPayload) =>
      apiPost<{
        id: number;
        title?: string;
        target_type?: BannerTargetType;
        target_id?: number | null;
        sort_order?: number;
        is_enabled?: boolean;
      }>('/banners', payload),
    sort: (payload: BannerSortPayload) =>
      apiPut<{ updated_count: number }>('/banners/sort', payload),
    update: (id: number, payload: UpdateBannerPayload) =>
      apiPatch<{ id: number; target_type?: BannerTargetType; target_id?: number | null; updated: boolean }>(
        `/banners/${id}`,
        payload,
      ),
    updateStatus: (id: number, payload: BannerStatusPayload) =>
      apiPatch<{ id: number; is_enabled: boolean }>(`/banners/${id}/status`, payload),
    remove: (id: number) => apiDelete<{ id: number; deleted: boolean }>(`/banners/${id}`),
  },

  /* A-NOT-01..03 (3) */
  notifications: {
    list: (params?: NotificationListParams) =>
      apiGet<PaginatedData<NotificationItem>>('/notifications', { params }),
    stats: (params?: NotificationStatsParams) =>
      apiGet<NotificationStats>('/notifications/stats', { params }),
    get: (id: number) => apiGet<NotificationItem>(`/notifications/${id}`),
  },

  /* A-LOG-01..02 (2) */
  operationLogs: {
    list: (params?: OperationLogListParams) =>
      apiGet<PaginatedData<OperationLogItem>>('/operation-logs', { params }),
    get: (id: number) => apiGet<OperationLogItem>(`/operation-logs/${id}`),
  },

  /* A-STAT-01..02 (2) */
  dashboard: {
    getOverview: () => apiGet<DashboardOverview>('/dashboard'),
    getStatistics: (params?: StatisticsParams) =>
      apiGet<DashboardStatistics>('/statistics', { params }),
  },
} as const;

export default adminApi;
