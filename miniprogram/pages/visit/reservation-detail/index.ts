import { visitApi } from '../../../services/api';
import { formatDate, formatDateTime, RESERVATION_STATUS_MAP } from '../../../utils/format';

interface ReservationDetail {
  id: number;
  reservation_no: string;
  status: string;
  statusLabel: string;
  statusTone: string;
  statusDesc: string;
  visit_date: string;
  slotText: string;
  party_size: number;
  contact_name: string;
  contact_phone: string;
  remark: string;
  reviewNote: string;
  cancelReason: string;
  created_at: string;
  arrivalStatusText: string;
  checkInResultText: string;
  arrivalTimeText: string;
}

const STATUS_DESCRIPTIONS: Record<string, string> = {
  pending_review: '预约已提交，请耐心等待管理员审核',
  approved: '审核已通过，请按预约时段到馆参观',
  rejected: '很抱歉，本次预约未通过审核',
  cancelled: '本次预约已取消，预约名额已释放',
  visited: '感谢到馆参观，期待再次光临',
  no_show: '预约时段内未到馆，已记为未到馆',
};

const ARRIVAL_STATUS_LABELS: Record<string, string> = {
  not_arrived: '未到馆',
  pending: '待核验',
  arrived: '已到馆',
  checked_in: '已到馆',
  checkin: '已到馆',
  success: '已到馆',
  no_show: '未到馆',
  late: '迟到到馆',
  failed: '核验未通过',
  rejected: '核验未通过',
  cancelled: '已取消',
};

const CHECKIN_RESULT_LABELS: Record<string, string> = {
  success: '核验通过',
  passed: '核验通过',
  ok: '核验通过',
  valid: '核验通过',
  failed: '核验未通过',
  invalid: '核验未通过',
  rejected: '核验未通过',
  pending: '待核验',
  cancelled: '已取消',
};

let detailRequestSeq = 0;

function asObject(value: any): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function shortClock(value: any): string {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = text.match(/(\d{1,2}:\d{2})/);
  return match ? match[1] : text;
}

function buildSlotText(raw: Record<string, any>): string {
  const slotObj = asObject(raw.time_slot || raw.slot || raw.slot_info);
  const name = String(
    raw.slot_name ||
      raw.time_slot_name ||
      slotObj.slot_name ||
      slotObj.name ||
      (typeof raw.slot === 'string' ? raw.slot : '') ||
      ''
  ).trim();
  const start = shortClock(raw.start_time || raw.slot_start_time || slotObj.start_time);
  const end = shortClock(raw.end_time || raw.slot_end_time || slotObj.end_time);
  let time = String(
    raw.slot_time || raw.time_range || raw.visit_time_range || slotObj.time_range || slotObj.slot_time || ''
  ).trim();
  if (!time && start && end) time = `${start}-${end}`;
  else if (!time) time = start || end || '';
  const parts: string[] = [];
  if (name) parts.push(name);
  if (time && (!name || name.indexOf(time) === -1)) parts.push(time);
  return parts.join(' ') || '-';
}

function normalizeDetail(rawInput: any, fallbackId: number): ReservationDetail {
  const raw = asObject(rawInput);
  const status = String(raw.status || raw.reservation_status || '');
  const statusMeta = RESERVATION_STATUS_MAP[status] || {
    label: String(raw.status_label || status || '未知状态'),
    tone: 'muted',
  };
  const statusDesc = String(
    raw.status_desc || raw.status_description || STATUS_DESCRIPTIONS[status] || '请留意预约状态变化'
  );

  const idNum = Number(raw.id ?? fallbackId);
  const partyNum = Number(raw.party_size ?? raw.people_count ?? raw.persons ?? 0);
  const createdAtRaw = raw.created_at || raw.submitted_at || raw.created_time || '';
  const reviewObj = asObject(raw.review);
  const reviewNote = String(
    raw.review_note ||
      raw.audit_note ||
      raw.review_comment ||
      raw.review_remark ||
      raw.audit_remark ||
      raw.reject_reason ||
      reviewObj.note ||
      reviewObj.remark ||
      reviewObj.comment ||
      ''
  ).trim();
  const cancelReason = String(raw.cancel_reason || raw.cancellation_reason || '').trim();

  const arrivalObj = asObject(
    raw.arrival || raw.arrival_record || raw.check_in || raw.checkin || raw.checkin_record || raw.arrival_info
  );
  const arrivalStatusRaw =
    raw.arrival_status ??
    raw.check_in_status ??
    raw.checkin_status ??
    raw.verify_status ??
    arrivalObj.status ??
    arrivalObj.arrival_status ??
    arrivalObj.result_status;
  const arrivalTimeRaw =
    raw.arrival_time ??
    raw.arrived_at ??
    raw.check_in_time ??
    raw.checkin_time ??
    raw.checked_in_at ??
    arrivalObj.arrival_time ??
    arrivalObj.check_in_time ??
    arrivalObj.checkin_time ??
    arrivalObj.checked_in_at ??
    arrivalObj.time ??
    arrivalObj.created_at;
  const resultRaw =
    raw.check_in_result ??
    raw.checkin_result ??
    raw.arrival_result ??
    raw.verify_result ??
    arrivalObj.result_label ??
    arrivalObj.result_text ??
    arrivalObj.message ??
    arrivalObj.remark ??
    arrivalObj.result;

  let arrivalStatusText = '';
  if (arrivalStatusRaw !== null && arrivalStatusRaw !== undefined && String(arrivalStatusRaw).trim()) {
    const key = String(arrivalStatusRaw).trim();
    arrivalStatusText = ARRIVAL_STATUS_LABELS[key] || key;
  }
  let checkInResultText = '';
  if (resultRaw !== null && resultRaw !== undefined && String(resultRaw).trim()) {
    const key = String(resultRaw).trim();
    checkInResultText = CHECKIN_RESULT_LABELS[key] || key;
  }
  const arrivalTimeText = arrivalTimeRaw ? formatDateTime(String(arrivalTimeRaw)) : '';

  if (!arrivalStatusText) {
    if (status === 'visited' || arrivalTimeText) arrivalStatusText = '已到馆';
    else arrivalStatusText = '未到馆';
  }
  if (!checkInResultText) {
    if (status === 'visited') checkInResultText = '核验通过，已入馆参观';
    else if (status === 'no_show') checkInResultText = '未按时到馆，未完成核验';
    else if (status === 'cancelled') checkInResultText = '预约已取消';
    else if (status === 'rejected') checkInResultText = '预约未通过审核';
    else checkInResultText = '尚未到馆核验';
  }

  return {
    id: Number.isFinite(idNum) ? idNum : fallbackId,
    reservation_no: String(raw.reservation_no || raw.no || raw.code || '-'),
    status,
    statusLabel: statusMeta.label,
    statusTone: statusMeta.tone,
    statusDesc,
    visit_date: formatDate(raw.visit_date || raw.date || ''),
    slotText: buildSlotText(raw),
    party_size: Number.isFinite(partyNum) ? partyNum : 0,
    contact_name: String(raw.contact_name || raw.visitor_name || raw.name || '-'),
    contact_phone: String(raw.contact_phone || raw.phone || '-'),
    remark: String(raw.remark || raw.visitor_remark || raw.note || '').trim(),
    reviewNote,
    cancelReason,
    created_at: createdAtRaw ? formatDateTime(String(createdAtRaw)) : '',
    arrivalStatusText,
    checkInResultText,
    arrivalTimeText: arrivalTimeText || '-',
  };
}

Page({
  data: {
    id: 0,
    loading: true,
    error: '',
    detail: null as ReservationDetail | null,
    canCancel: false,
    cancelling: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options && options.id);
    if (!Number.isFinite(id) || id <= 0) {
      this.setData({ loading: false, error: '预约信息不存在' });
      return;
    }
    this.setData({ id });
    this.loadDetail();
  },

  onUnload() {
    detailRequestSeq += 1;
  },

  async loadDetail(silent = false) {
    const id = this.data.id;
    if (!id) return;
    const seq = ++detailRequestSeq;
    if (!silent) this.setData({ loading: true, error: '' });
    try {
      const detailPromise = visitApi.getDetail(id);
      const statusPromise = visitApi.getStatus(id).catch(() => null);
      const results = await Promise.all([detailPromise, statusPromise]);
      if (seq !== detailRequestSeq) return;
      const detailRes: any = results[0];
      const statusRes: any = results[1];
      const body = asObject(detailRes);
      const raw =
        body.reservation && typeof body.reservation === 'object'
          ? body.reservation
          : body.data && typeof body.data === 'object' && !Array.isArray(body.data)
            ? body.data
            : body;
      const detail = normalizeDetail(raw, id);
      const canCancel =
        statusRes && typeof statusRes.can_cancel === 'boolean'
          ? statusRes.can_cancel
          : detail.status === 'pending_review' || detail.status === 'approved';
      this.setData({ detail, canCancel, loading: false, error: '' });
    } catch (err: any) {
      if (seq !== detailRequestSeq) return;
      if (silent) {
        wx.showToast({ title: (err && err.message) || '刷新预约详情失败', icon: 'none' });
        return;
      }
      this.setData({ loading: false, error: (err && err.message) || '预约详情加载失败' });
    }
  },

  onRetry() {
    this.loadDetail();
  },

  onCancelTap() {
    if (!this.data.canCancel || this.data.cancelling || !this.data.detail) return;
    wx.showModal({
      title: '取消预约',
      content: '取消后预约名额将释放，确定要取消本次预约吗？',
      confirmText: '确认取消',
      cancelText: '再想想',
      confirmColor: '#BA1A1A',
      success: (res) => {
        if (res.confirm) {
          this.doCancel();
        }
      },
    });
  },

  async doCancel() {
    if (this.data.cancelling) return;
    this.setData({ cancelling: true });
    try {
      await visitApi.cancel(this.data.id);
      wx.showToast({ title: '已取消预约', icon: 'success' });
      this.setData({ cancelling: false, canCancel: false });
      await this.loadDetail(true);
    } catch (err: any) {
      this.setData({ cancelling: false });
      wx.showToast({ title: (err && err.message) || '取消预约失败', icon: 'none' });
    }
  },
});
