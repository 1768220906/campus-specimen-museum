import { visitApi } from '../../../services/api';
import { generateIdempotencyKey } from '../../../services/request';
import { authStore } from '../../../store/auth';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

interface RuleItem {
  key: string;
  title: string;
  content: string;
}

interface VisitDateItem {
  date: string;
  weekday: string;
  monthDay: string;
  disabled: boolean;
  reason: string;
}

interface VisitSlotItem {
  id: number;
  name: string;
  time: string;
  remaining: number;
  disabled: boolean;
}

let slotRequestSeq = 0;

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
    return normalizeText(value.content ?? value.text ?? value.notice ?? value.label ?? value.description ?? '');
  }
  return String(value);
}

function parseDate(date: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return null;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function shortClock(value: any): string {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = text.match(/(\d{1,2}:\d{2})/);
  return match ? match[1] : text;
}

function mapDateItem(rawItem: any): VisitDateItem {
  const raw = rawItem || {};
  let date = String(raw.date || raw.visit_date || raw.value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(date)) date = date.slice(0, 10);
  const parsed = parseDate(date);
  let weekday = String(raw.weekday || raw.week_label || raw.day_label || '').trim();
  let monthDay = '';
  if (parsed) {
    if (!weekday && raw.day_of_week !== undefined && raw.day_of_week !== null && raw.day_of_week !== '') {
      const dow = Number(raw.day_of_week);
      if (Number.isFinite(dow)) weekday = WEEKDAYS[((dow % 7) + 7) % 7] || '';
    }
    if (!weekday) weekday = WEEKDAYS[parsed.getDay()];
    monthDay = `${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  } else {
    monthDay = String(raw.month_day || raw.label || date).trim();
  }
  const statusText = String(raw.status || '').toLowerCase();
  const isClosed =
    raw.is_open === false ||
    raw.open === false ||
    raw.is_closed === true ||
    raw.closed === true ||
    raw.available === false ||
    ['closed', 'unavailable', 'disabled', 'holiday'].indexOf(statusText) !== -1;
  const remainingRaw = raw.remaining_quota ?? raw.remaining ?? raw.available_quota;
  const remainingNum = remainingRaw === null || remainingRaw === undefined ? NaN : Number(remainingRaw);
  const isFull = Number.isFinite(remainingNum) && remainingNum <= 0;
  const disabled = isClosed || isFull;
  let reason = '';
  if (disabled) {
    reason =
      String(raw.reason || raw.close_reason || raw.status_label || raw.note || '').trim() ||
      (isClosed ? '闭馆' : '已约满');
  }
  return {
    date,
    weekday: weekday || '日期',
    monthDay: monthDay || date,
    disabled,
    reason,
  };
}

function mapSlotItem(rawItem: any, index: number): VisitSlotItem {
  const raw = rawItem || {};
  const slotObj = raw.time_slot && typeof raw.time_slot === 'object' ? raw.time_slot : {};
  const idNum = Number(raw.id ?? raw.slot_id ?? raw.time_slot_id ?? slotObj.id);
  const id = Number.isFinite(idNum) ? idNum : index + 1;
  const name = String(
    raw.slot_name || raw.name || raw.title || raw.period || slotObj.slot_name || slotObj.name || `时段${index + 1}`
  );
  const start = shortClock(raw.start_time || slotObj.start_time);
  const end = shortClock(raw.end_time || slotObj.end_time);
  let time = String(raw.time_range || raw.slot_time || raw.time_text || slotObj.time_range || slotObj.slot_time || '').trim();
  if (!time && start && end) time = `${start} - ${end}`;
  else if (!time) time = start || end || '';
  if (time && name.indexOf(time) !== -1) time = '';

  let remainingRaw = raw.remaining_quota ?? raw.remaining ?? raw.available_quota ?? raw.available_count ?? raw.left_quota;
  if (remainingRaw === null || remainingRaw === undefined) {
    const quotaRaw = raw.quota ?? raw.total_quota ?? raw.capacity;
    const usedRaw = raw.reserved_count ?? raw.booked_count ?? raw.used_count ?? raw.registered_count;
    if (quotaRaw !== null && quotaRaw !== undefined) {
      remainingRaw = Math.max(0, Number(quotaRaw) - Number(usedRaw || 0));
    }
  }
  const remainingNum = Number(remainingRaw);
  const remaining = Number.isFinite(remainingNum) && remainingNum > 0 ? Math.floor(remainingNum) : 0;
  const disabled =
    remaining <= 0 ||
    raw.is_available === false ||
    raw.available === false ||
    raw.is_closed === true ||
    String(raw.status || '').toLowerCase() === 'closed';
  return {
    id,
    name,
    time,
    remaining,
    disabled,
  };
}

Page({
  data: {
    rulesLoading: true,
    rulesTitle: '参观须知',
    rulesMeta: '',
    rulesNotice: '',
    ruleItems: [] as RuleItem[],
    maxPeople: 5,
    datesLoading: true,
    dates: [] as VisitDateItem[],
    selectedDate: '',
    slotsLoading: false,
    slots: [] as VisitSlotItem[],
    selectedSlotId: null as number | null,
    partySize: 1,
    contactName: '',
    contactPhone: '',
    remark: '',
    submitting: false,
  },

  onLoad() {
    const user = authStore.getUser();
    if (user) {
      const phone = user.phone && !user.phone.includes('*') ? user.phone : '';
      this.setData({
        contactName: user.real_name || user.nickname || '',
        contactPhone: phone,
      });
    }
    this.loadRules();
    this.loadDates();
  },

  onUnload() {
    slotRequestSeq += 1;
  },

  async loadRules() {
    this.setData({ rulesLoading: true });
    try {
      const res: any = await visitApi.getRules();
      const data = res && typeof res === 'object' && !Array.isArray(res) ? res : {};
      const maxRaw = data.max_reservation_people ?? data.max_people ?? data.max_party_size ?? 5;
      let maxPeople = Math.floor(Number(maxRaw));
      if (!Number.isFinite(maxPeople) || maxPeople < 1) maxPeople = 5;
      const title = String(data.title || data.name || '参观须知').trim() || '参观须知';
      const notice = normalizeText(data.notice ?? data.tips ?? data.remark ?? data.summary ?? '');

      const candidates = [data.rules, data.items, data.rule_items, data.museum_rules, data.guides, data.notices];
      const list = candidates.find((entry) => Array.isArray(entry) && entry.length > 0);
      const items: RuleItem[] = [];
      if (Array.isArray(list)) {
        list.forEach((entry: any) => {
          if (typeof entry === 'string') {
            const content = entry.trim();
            if (content) items.push({ key: `rule-${items.length}`, title: '', content });
            return;
          }
          if (entry && typeof entry === 'object') {
            const itemTitle = String(entry.title || entry.name || entry.heading || '').trim();
            const itemContent = normalizeText(
              entry.content ?? entry.description ?? entry.text ?? entry.rule ?? entry.desc ?? ''
            );
            if (itemTitle || itemContent) {
              items.push({ key: `rule-${items.length}`, title: itemTitle, content: itemContent });
            }
          }
        });
      }
      if (!items.length) {
        const contentCandidates = [
          data.content,
          data.description,
          data.text,
          data.rules_text,
          typeof data.rules === 'string' ? data.rules : '',
          typeof data.items === 'string' ? data.items : '',
        ];
        const rawContent = contentCandidates.find((entry) => typeof entry === 'string' && entry.trim());
        const text = normalizeText(rawContent || '');
        if (text) {
          text
            .split(/\n+/)
            .map((line) => line.trim())
            .filter(Boolean)
            .forEach((line) => {
              items.push({ key: `rule-${items.length}`, title: '', content: line });
            });
        }
      }
      if (!items.length) {
        items.push({ key: 'rule-fallback', title: '', content: '请遵守馆内参观秩序，文明参观。' });
      }

      const advanceRaw = data.advance_days ?? data.advance_booking_days ?? data.max_advance_days;
      let rulesMeta = `单次最多 ${maxPeople} 人`;
      const advanceDays = Number(advanceRaw);
      if (
        advanceRaw !== null &&
        advanceRaw !== undefined &&
        Number.isFinite(advanceDays) &&
        advanceDays > 0
      ) {
        rulesMeta = `可提前 ${Math.floor(advanceDays)} 天 · ${rulesMeta}`;
      }
      const partySize = Math.min(Math.max(1, this.data.partySize), maxPeople);
      this.setData({
        rulesTitle: title,
        rulesMeta,
        rulesNotice: notice,
        ruleItems: items,
        maxPeople,
        partySize,
        rulesLoading: false,
      });
    } catch {
      this.setData({
        rulesLoading: false,
        ruleItems: [{ key: 'rule-fallback', title: '', content: '请遵守馆内参观秩序，文明参观。' }],
        rulesMeta: `单次最多 ${this.data.maxPeople} 人`,
      });
    }
  },

  async loadDates() {
    this.setData({ datesLoading: true });
    try {
      const res: any = await visitApi.getAvailableDates();
      const rawItems: any[] = Array.isArray(res)
        ? res
        : Array.isArray(res && res.items)
          ? res.items
          : Array.isArray(res && res.dates)
            ? res.dates
            : [];
      const dates = rawItems.map((item) => mapDateItem(item)).filter((item) => Boolean(item.date));
      this.setData({ dates, datesLoading: false });
      if (!this.data.selectedDate && dates.length) {
        const firstOpen = dates.find((item) => !item.disabled);
        if (firstOpen) {
          this.setData({ selectedDate: firstOpen.date });
          this.loadSlots(firstOpen.date);
        }
      }
    } catch (err: any) {
      this.setData({ dates: [], datesLoading: false });
      wx.showToast({ title: (err && err.message) || '可预约日期加载失败', icon: 'none' });
    }
  },

  onSelectDate(e: any) {
    const date = String((e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.date) || '');
    const target = this.data.dates.find((item) => item.date === date);
    if (!target) return;
    if (target.disabled) {
      wx.showToast({ title: target.reason || '该日期不可预约', icon: 'none' });
      return;
    }
    if (date === this.data.selectedDate && (this.data.slots.length > 0 || this.data.slotsLoading)) return;
    this.setData({ selectedDate: date, selectedSlotId: null, slots: [] });
    this.loadSlots(date);
  },

  async loadSlots(date: string) {
    const seq = ++slotRequestSeq;
    this.setData({ slotsLoading: true, slots: [], selectedSlotId: null });
    try {
      const res: any = await visitApi.getTimeSlots(date);
      if (seq !== slotRequestSeq || date !== this.data.selectedDate) return;
      const rawItems: any[] = Array.isArray(res)
        ? res
        : Array.isArray(res && res.items)
          ? res.items
          : Array.isArray(res && res.slots)
            ? res.slots
            : [];
      const slots = rawItems.map((item, index) => mapSlotItem(item, index));
      this.setData({ slots, slotsLoading: false });
    } catch (err: any) {
      if (seq !== slotRequestSeq) return;
      this.setData({ slots: [], slotsLoading: false });
      wx.showToast({ title: (err && err.message) || '可预约时段加载失败', icon: 'none' });
    }
  },

  onSelectSlot(e: any) {
    const id = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    const slot = this.data.slots.find((item) => item.id === id);
    if (!slot) return;
    if (slot.disabled) {
      wx.showToast({ title: '该时段已约满', icon: 'none' });
      return;
    }
    this.setData({ selectedSlotId: slot.id });
  },

  onDecreaseParty() {
    if (this.data.partySize <= 1) return;
    this.setData({ partySize: this.data.partySize - 1 });
  },

  onIncreaseParty() {
    const max = this.data.maxPeople;
    if (this.data.partySize >= max) {
      wx.showToast({ title: `最多可预约 ${max} 人`, icon: 'none' });
      return;
    }
    this.setData({ partySize: this.data.partySize + 1 });
  },

  onContactNameInput(e: any) {
    this.setData({ contactName: String((e.detail && e.detail.value) || '') });
  },

  onContactPhoneInput(e: any) {
    this.setData({ contactPhone: String((e.detail && e.detail.value) || '') });
  },

  onRemarkInput(e: any) {
    this.setData({ remark: String((e.detail && e.detail.value) || '') });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    const { selectedDate, selectedSlotId, slots, partySize, maxPeople, contactName, contactPhone, remark } =
      this.data;
    if (!selectedDate) {
      wx.showToast({ title: '请选择参观日期', icon: 'none' });
      return;
    }
    if (selectedSlotId === null) {
      wx.showToast({ title: '请选择参观时段', icon: 'none' });
      return;
    }
    const slot = slots.find((item) => item.id === selectedSlotId);
    if (!slot || slot.disabled || slot.remaining <= 0) {
      wx.showToast({ title: '所选时段已约满，请重新选择', icon: 'none' });
      return;
    }
    if (partySize < 1 || partySize > maxPeople) {
      wx.showToast({ title: `参观人数需在 1-${maxPeople} 人之间`, icon: 'none' });
      return;
    }
    if (slot.remaining < partySize) {
      wx.showToast({ title: `该时段仅剩 ${slot.remaining} 个名额`, icon: 'none' });
      return;
    }
    const name = contactName.trim();
    const phone = contactPhone.trim();
    if (!name) {
      wx.showToast({ title: '请输入联系人姓名', icon: 'none' });
      return;
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的11位手机号', icon: 'none' });
      return;
    }
    if (!authStore.requireLogin('/pages/visit/booking/index')) return;

    this.setData({ submitting: true });
    try {
      const res: any = await visitApi.createReservation(
        {
          visit_date: selectedDate,
          time_slot_id: selectedSlotId,
          party_size: partySize,
          contact_name: name,
          contact_phone: phone,
          remark: remark.trim(),
        },
        generateIdempotencyKey('vis')
      );
      const reservationId = res && (res.id ?? (res.reservation && res.reservation.id) ?? res.reservation_id);
      wx.showToast({ title: '预约成功', icon: 'success' });
      this.setData({ submitting: false });
      if (reservationId !== null && reservationId !== undefined) {
        wx.redirectTo({ url: `/pages/visit/reservation-detail/index?id=${reservationId}` });
      } else {
        wx.redirectTo({ url: '/pages/visit/my-reservations/index' });
      }
    } catch (err: any) {
      this.setData({ submitting: false });
      wx.showToast({ title: (err && err.message) || '提交失败，请稍后重试', icon: 'none' });
    }
  },
});
