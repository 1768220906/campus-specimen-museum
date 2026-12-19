import { activityApi } from '../../../services/api';
import { generateIdempotencyKey } from '../../../services/request';
import { authStore } from '../../../store/auth';
import {
  ACTIVITY_CATEGORY_MAP,
  ACTIVITY_REG_STATUS_MAP,
  formatDateTime,
  resolveMediaUrl,
} from '../../../utils/format';

interface ActivityInfo {
  id: number;
  title: string;
  coverUrl: string;
  category: string;
  categoryLabel: string;
  displayStatus: string;
  displayStatusTone: string;
  timeText: string;
  location: string;
  speaker: string;
  remainingQuota: number;
  quota: number;
  intro: string;
  notice: string;
  registrationOpen: boolean;
}

interface RegistrationInfo {
  id: number;
  status: string;
  statusLabel: string;
  statusTone: string;
  createdAt: string;
}

const DISPLAY_STATUS_MAP: Record<string, string> = {
  upcoming: '即将开始',
  not_started: '即将开始',
  soon: '即将开始',
  registration: '报名中',
  registering: '报名中',
  signup: '报名中',
  open: '报名中',
  ongoing: '进行中',
  in_progress: '进行中',
  ended: '已结束',
  finished: '已结束',
  closed: '已结束',
  cancelled: '已取消',
};

let detailRequestSeq = 0;

function asObject(value: any): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeText(value: any): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeText(item))
      .filter(Boolean)
      .join('\n');
  }
  if (typeof value === 'object') {
    return normalizeText(value.content ?? value.text ?? value.notice ?? value.remark ?? '');
  }
  return String(value);
}

function displayDateTime(value: any): string {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return formatDateTime(text);
}

function buildTimeText(data: Record<string, any>): string {
  const explicit = data.time_text || data.time_range || data.activity_time || data.hold_time;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  const startRaw = data.start_time || data.start_at || data.activity_start_time || data.startTime;
  const endRaw = data.end_time || data.end_at || data.activity_end_time || data.endTime;
  const start = startRaw ? displayDateTime(startRaw) : '';
  const end = endRaw ? displayDateTime(endRaw) : '';
  const validStart = Boolean(start);
  const validEnd = Boolean(end);
  if (validStart && validEnd) {
    const startDate = start.slice(0, 10);
    const endDate = end.slice(0, 10);
    if (startDate === endDate && start.length > 10 && end.length > 10) {
      const startTime = start.slice(11);
      const endTime = end.slice(11);
      if (startTime === endTime) return `${startDate} ${startTime}`;
      return `${startDate} ${startTime} - ${endTime}`;
    }
    return `${start} - ${end}`;
  }
  if (validStart) return start;
  if (validEnd) return end;
  return '-';
}

function resolveDisplayStatus(
  data: Record<string, any>,
  registrationOpen: boolean
): { label: string; tone: string } {
  const raw = data.display_status ?? data.displayStatus;
  let key = '';
  let label = '';
  if (typeof raw === 'string') {
    key = raw.trim();
    label = DISPLAY_STATUS_MAP[key] || key;
  } else if (raw && typeof raw === 'object') {
    key = String(raw.code || raw.value || raw.status || '');
    label = String(raw.label || raw.text || raw.name || DISPLAY_STATUS_MAP[key] || key);
  }
  if (!label) {
    label = String(data.status_label || data.activity_status_label || '').trim();
  }
  if (!label) {
    label = registrationOpen ? '报名中' : '已结束';
  }
  const probe = `${key} ${label}`.toLowerCase();
  let tone = 'primary';
  if (/ended|finished|closed|cancel|结束|取消|截止/.test(probe)) tone = 'muted';
  else if (/registration|register|signup|open|ongoing|报名中|进行中/.test(probe)) tone = 'success';
  else if (/upcoming|not_started|soon|即将/.test(probe)) tone = 'warning';
  return { label, tone };
}

function normalizeActivity(rawInput: any, fallbackId: number): ActivityInfo {
  const data = asObject(rawInput);
  const coverSource =
    data.cover_url ||
    data.cover_image ||
    data.cover_image_url ||
    data.image_url ||
    data.image ||
    (typeof data.cover === 'string' ? data.cover : asObject(data.cover).url);
  const coverUrl = resolveMediaUrl(typeof coverSource === 'string' ? coverSource : '');
  const title = String(data.title || data.name || '科普活动');
  const category = String(data.category || data.category_type || '');
  const categoryLabel =
    ACTIVITY_CATEGORY_MAP[category] || String(data.category_label || category || '科普活动');

  const quotaRaw = data.quota ?? data.max_participants ?? data.max_people ?? data.capacity ?? data.total_quota;
  let quota = quotaRaw === null || quotaRaw === undefined ? 0 : Math.floor(Number(quotaRaw));
  if (!Number.isFinite(quota) || quota < 0) quota = 0;
  const registeredRaw =
    data.registered_count ?? data.registered ?? data.enrolled_count ?? data.enroll_count ?? data.participant_count;
  let registered = registeredRaw === null || registeredRaw === undefined ? 0 : Math.floor(Number(registeredRaw));
  if (!Number.isFinite(registered) || registered < 0) registered = 0;
  const remainingRaw = data.remaining_quota ?? data.remaining ?? data.available_quota ?? data.left_quota;
  let remainingQuota: number;
  if (remainingRaw !== null && remainingRaw !== undefined && Number.isFinite(Number(remainingRaw))) {
    remainingQuota = Math.max(0, Math.floor(Number(remainingRaw)));
  } else if (quota > 0) {
    remainingQuota = Math.max(0, quota - registered);
  } else {
    remainingQuota = 0;
  }

  let registrationOpen = true;
  const openFlag = data.registration_open ?? data.is_registration_open ?? data.can_register;
  if (typeof openFlag === 'boolean') {
    registrationOpen = openFlag;
  } else if (openFlag === 0 || openFlag === '0') {
    registrationOpen = false;
  } else if (openFlag === 1 || openFlag === '1') {
    registrationOpen = true;
  } else if (typeof data.registration_status === 'string') {
    const statusText = data.registration_status.toLowerCase();
    if (/closed|ended|full|not_started|cancelled|finished/.test(statusText)) registrationOpen = false;
    else if (/open|registering|available|signup|ongoing/.test(statusText)) registrationOpen = true;
  } else if (data.register_enabled !== undefined && data.register_enabled !== null) {
    registrationOpen = Boolean(data.register_enabled);
  }

  const deadlineRaw =
    data.registration_end_time ||
    data.register_deadline ||
    data.registration_deadline ||
    data.signup_end_time ||
    data.registration_end;
  if (registrationOpen && deadlineRaw) {
    const deadline = new Date(String(deadlineRaw)).getTime();
    if (!Number.isNaN(deadline) && deadline < Date.now()) registrationOpen = false;
  }
  const endRaw = data.end_time || data.end_at || data.activity_end_time;
  if (registrationOpen && endRaw) {
    const endTs = new Date(String(endRaw)).getTime();
    if (!Number.isNaN(endTs) && endTs < Date.now()) registrationOpen = false;
  }

  const displayStatus = resolveDisplayStatus(data, registrationOpen);
  const speakerSource =
    data.speaker ??
    data.speaker_name ??
    data.lecturer ??
    data.presenter ??
    asObject(data.speaker_info).name ??
    '';
  const speaker =
    typeof speakerSource === 'string'
      ? speakerSource.trim()
      : String(asObject(speakerSource).name || '').trim();
  const location = String(data.location || data.venue || data.place || data.address || '待定');
  const intro = normalizeText(data.intro ?? data.introduction ?? data.content ?? data.description ?? '');
  const notice = normalizeText(data.notice ?? data.tips ?? data.reminder ?? data.notes ?? '');

  const idNum = Number(data.id ?? fallbackId);
  return {
    id: Number.isFinite(idNum) ? idNum : fallbackId,
    title,
    coverUrl,
    category,
    categoryLabel,
    displayStatus: displayStatus.label,
    displayStatusTone: displayStatus.tone,
    timeText: buildTimeText(data),
    location,
    speaker,
    remainingQuota,
    quota,
    intro,
    notice,
    registrationOpen,
  };
}

function normalizeRegistration(rawInput: any): RegistrationInfo | null {
  if (!rawInput) return null;
  let raw: Record<string, any>;
  if (typeof rawInput === 'string') {
    raw = { status: rawInput };
  } else if (typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    raw = rawInput;
  } else {
    return null;
  }
  const status = String(raw.status || raw.registration_status || '');
  const meta = ACTIVITY_REG_STATUS_MAP[status] || {
    label: String(raw.status_label || status || '已报名'),
    tone: 'muted',
  };
  const idNum = Number(raw.id ?? raw.registration_id ?? raw.activity_registration_id);
  const createdRaw = raw.created_at || raw.registered_at || raw.submit_time || raw.created_time || '';
  return {
    id: Number.isFinite(idNum) ? idNum : 0,
    status,
    statusLabel: meta.label,
    statusTone: meta.tone,
    createdAt: createdRaw ? formatDateTime(String(createdRaw)) : '',
  };
}

Page({
  data: {
    id: 0,
    loading: true,
    error: '',
    activity: null as ActivityInfo | null,
    myRegistration: null as RegistrationInfo | null,
    canCancelRegistration: false,
    canRegister: false,
    closedReason: '',
    registrationHint: '',
    showRegisterForm: false,
    contactName: '',
    contactPhone: '',
    submitting: false,
    cancelling: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options && options.id);
    if (!Number.isFinite(id) || id <= 0) {
      this.setData({ loading: false, error: '活动信息不存在' });
      return;
    }
    const user = authStore.getUser();
    const phone = user && user.phone && !user.phone.includes('*') ? user.phone : '';
    this.setData({
      id,
      contactName: user ? user.real_name || user.nickname || '' : '',
      contactPhone: phone,
    });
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
      const res: any = await activityApi.getDetail(id);
      if (seq !== detailRequestSeq) return;
      const body = asObject(res);
      const raw =
        body.activity && typeof body.activity === 'object'
          ? body.activity
          : body.data && typeof body.data === 'object' && !Array.isArray(body.data)
            ? body.data
            : body;
      const activity = normalizeActivity(raw, id);
      const regRaw =
        raw.my_registration ?? raw.myRegistration ?? body.my_registration ?? body.myRegistration ?? null;
      const myRegistration = normalizeRegistration(regRaw);
      const canCancelRegistration = Boolean(
        myRegistration && (myRegistration.status === 'pending_review' || myRegistration.status === 'approved')
      );

      let canRegister = false;
      let closedReason = '';
      let registrationHint = '';
      if (myRegistration) {
        if (myRegistration.status === 'pending_review') {
          registrationHint = '报名已提交，请等待管理员审核';
        } else if (myRegistration.status === 'approved') {
          registrationHint = '报名成功，请按时参加活动';
        } else if (myRegistration.status === 'cancelled') {
          registrationHint = '报名已取消，不可再次报名';
        } else if (myRegistration.status === 'rejected') {
          registrationHint = '报名未通过审核';
        } else if (myRegistration.status === 'attended') {
          registrationHint = '已参加活动';
        } else if (myRegistration.status === 'no_show') {
          registrationHint = '未到场参加';
        } else {
          registrationHint = '已提交报名记录';
        }
      } else if (!activity.registrationOpen) {
        closedReason = /结束|截止|取消/.test(activity.displayStatus) ? activity.displayStatus : '报名已截止';
      } else if (activity.remainingQuota <= 0) {
        closedReason = '名额已满';
      } else {
        canRegister = true;
      }

      this.setData({
        activity,
        myRegistration,
        canCancelRegistration,
        canRegister,
        closedReason,
        registrationHint,
        loading: false,
        error: '',
      });
    } catch (err: any) {
      if (seq !== detailRequestSeq) return;
      if (silent) {
        wx.showToast({ title: (err && err.message) || '刷新活动信息失败', icon: 'none' });
        return;
      }
      this.setData({ loading: false, error: (err && err.message) || '活动详情加载失败' });
    }
  },

  onRetry() {
    this.loadDetail();
  },

  onOpenRegister() {
    if (this.data.submitting) return;
    const redirect = `/pages/activity/detail/index?id=${this.data.id}`;
    if (!authStore.requireLogin(redirect)) return;
    const user = authStore.getUser();
    const userName = user ? user.real_name || user.nickname || '' : '';
    const userPhone = user && user.phone && !user.phone.includes('*') ? user.phone : '';
    this.setData({
      showRegisterForm: true,
      contactName: this.data.contactName || userName,
      contactPhone: this.data.contactPhone || userPhone,
    });
  },

  onCloseRegister() {
    if (this.data.submitting) return;
    this.setData({ showRegisterForm: false });
  },

  noop() {},

  onContactNameInput(e: any) {
    this.setData({ contactName: String((e.detail && e.detail.value) || '') });
  },

  onContactPhoneInput(e: any) {
    this.setData({ contactPhone: String((e.detail && e.detail.value) || '') });
  },

  async onSubmitRegister() {
    if (this.data.submitting) return;
    const name = this.data.contactName.trim();
    const phone = this.data.contactPhone.trim();
    if (!name) {
      wx.showToast({ title: '请输入联系人姓名', icon: 'none' });
      return;
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的11位手机号', icon: 'none' });
      return;
    }
    if (!this.data.canRegister) {
      wx.showToast({ title: this.data.closedReason || '当前不可报名', icon: 'none' });
      return;
    }
    const redirect = `/pages/activity/detail/index?id=${this.data.id}`;
    if (!authStore.requireLogin(redirect)) return;

    this.setData({ submitting: true });
    try {
      await activityApi.register(
        this.data.id,
        {
          contact_name: name,
          contact_phone: phone,
        },
        generateIdempotencyKey('act')
      );
      wx.showToast({ title: '报名成功', icon: 'success' });
      this.setData({ submitting: false, showRegisterForm: false });
      await this.loadDetail(true);
    } catch (err: any) {
      this.setData({ submitting: false });
      wx.showToast({ title: (err && err.message) || '报名失败，请稍后重试', icon: 'none' });
    }
  },

  onCancelRegistration() {
    if (this.data.cancelling || !this.data.myRegistration) return;
    const reg = this.data.myRegistration;
    if (!reg.id) {
      wx.showToast({ title: '报名记录异常，无法取消', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '取消报名',
      content: '确定要取消本次活动的报名吗？',
      confirmText: '确认取消',
      cancelText: '再想想',
      confirmColor: '#BA1A1A',
      success: (res) => {
        if (res.confirm) {
          this.doCancelRegistration(reg.id);
        }
      },
    });
  },

  async doCancelRegistration(regId: number) {
    if (this.data.cancelling) return;
    this.setData({ cancelling: true });
    try {
      await activityApi.cancelRegistration(regId);
      wx.showToast({ title: '已取消报名', icon: 'success' });
      this.setData({ cancelling: false });
      await this.loadDetail(true);
    } catch (err: any) {
      this.setData({ cancelling: false });
      wx.showToast({ title: (err && err.message) || '取消报名失败', icon: 'none' });
    }
  },
});
