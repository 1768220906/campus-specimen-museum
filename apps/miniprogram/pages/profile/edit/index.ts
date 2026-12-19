import { userApi } from '../../../services/api';
import { authStore, IDENTITY_LABELS, UserProfile } from '../../../store/auth';

type IdentityValue = 'student' | 'teacher' | 'other_campus';

interface InputEvent {
  detail: {
    value: string;
  };
}

interface PickerEvent {
  detail: {
    value: string | number;
  };
}

const IDENTITY_VALUES: IdentityValue[] = ['student', 'teacher', 'other_campus'];
const IDENTITY_LABELS_LIST: string[] = IDENTITY_VALUES.map((value) => IDENTITY_LABELS[value]);

let countdownTimer: ReturnType<typeof setInterval> | null = null;

function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  const value = phone.trim();
  if (value.length < 7) return value;
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}

Page({
  data: {
    loggedIn: true,
    loading: false,
    saving: false,
    sendingCode: false,
    binding: false,
    nickname: '',
    realName: '',
    identityType: '' as string,
    identityIndex: 0,
    identityLabels: IDENTITY_LABELS_LIST,
    identityDisplay: '请选择身份类型',
    studentStaffNo: '',
    college: '',
    phoneMask: '未绑定手机号',
    hasPhone: false,
    phone: '',
    code: '',
    countdown: 0,
  },

  onLoad() {
    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false });
      authStore.requireLogin('/pages/profile/edit/index');
      return;
    }
    this.setData({ loggedIn: true });
  },

  onShow() {
    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false, loading: false });
      return;
    }
    this.setData({ loggedIn: true });
    this.loadProfile();
  },

  onUnload() {
    this.clearCountdownTimer();
  },

  async loadProfile() {
    this.setData({ loading: true });
    try {
      const profile = await userApi.getProfile();
      if (profile) {
        authStore.setUser(profile);
        this.applyProfile(profile);
      }
    } catch {
      const cached = authStore.getUser();
      if (cached) {
        this.applyProfile(cached);
      }
    } finally {
      this.setData({ loading: false });
    }
  },

  applyProfile(user: UserProfile) {
    const identityType = user.identity_type || '';
    const identityIndex = identityType ? Math.max(0, IDENTITY_VALUES.indexOf(identityType as IdentityValue)) : 0;
    const identityDisplay = identityType
      ? IDENTITY_LABELS[identityType] || user.identity_type_label || identityType
      : '请选择身份类型';
    const phone = user.phone || this.data.phone || '';
    this.setData({
      nickname: user.nickname || '',
      realName: user.real_name || '',
      identityType,
      identityIndex,
      identityDisplay,
      studentStaffNo: user.student_staff_no || '',
      college: user.college || '',
      phone,
      phoneMask: user.phone_mask || maskPhone(phone) || '未绑定手机号',
      hasPhone: Boolean(user.phone || user.phone_mask || phone),
    });
  },

  applyPhone(user: UserProfile) {
    const phone = user.phone || this.data.phone || '';
    this.setData({
      phone,
      phoneMask: user.phone_mask || maskPhone(phone) || '未绑定手机号',
      hasPhone: Boolean(user.phone || user.phone_mask || phone),
    });
  },

  onNicknameInput(e: InputEvent) {
    this.setData({ nickname: e.detail.value });
  },

  onRealNameInput(e: InputEvent) {
    this.setData({ realName: e.detail.value });
  },

  onStudentStaffNoInput(e: InputEvent) {
    this.setData({ studentStaffNo: e.detail.value });
  },

  onCollegeInput(e: InputEvent) {
    this.setData({ college: e.detail.value });
  },

  onPhoneInput(e: InputEvent) {
    this.setData({ phone: e.detail.value.replace(/[^\d]/g, '').slice(0, 11) });
  },

  onCodeInput(e: InputEvent) {
    this.setData({ code: e.detail.value.replace(/\s/g, '').slice(0, 6) });
  },

  onIdentityChange(e: PickerEvent) {
    const index = Number(e.detail.value);
    const value = IDENTITY_VALUES[index];
    if (!value) return;
    this.setData({
      identityIndex: index,
      identityType: value,
      identityDisplay: IDENTITY_LABELS[value] || IDENTITY_LABELS_LIST[index],
    });
  },

  async onSaveTap() {
    if (this.data.saving) return;
    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false });
      wx.showToast({ title: '请先登录', icon: 'none' });
      return;
    }

    const nickname = this.data.nickname.trim();
    if (!nickname) {
      wx.showToast({ title: '请输入昵称', icon: 'none' });
      return;
    }

    const realName = this.data.realName.trim();
    const identityType = this.data.identityType || null;
    const studentStaffNo = this.data.studentStaffNo.trim();
    const college = this.data.college.trim();
    const payload: Record<string, any> = {
      nickname,
      real_name: realName || null,
      identity_type: identityType,
      student_staff_no: studentStaffNo || null,
      college: college || null,
    };

    this.setData({ saving: true });
    try {
      const updated = await userApi.updateProfile(payload);
      const safeUpdated = (updated || {}) as Partial<UserProfile>;
      const base = authStore.getUser();
      const merged: UserProfile = {
        ...(base || ({} as UserProfile)),
        ...safeUpdated,
        nickname: safeUpdated.nickname !== undefined ? safeUpdated.nickname : nickname,
        real_name: safeUpdated.real_name !== undefined ? safeUpdated.real_name : (realName || null),
        identity_type:
          safeUpdated.identity_type !== undefined
            ? safeUpdated.identity_type
            : (identityType as UserProfile['identity_type']),
        student_staff_no:
          safeUpdated.student_staff_no !== undefined ? safeUpdated.student_staff_no : (studentStaffNo || null),
        college: safeUpdated.college !== undefined ? safeUpdated.college : (college || null),
      };
      authStore.setUser(merged);
      this.applyProfile(merged);
      wx.showToast({ title: '资料已保存', icon: 'success' });
    } catch {
      // 请求层已统一提示错误
    } finally {
      this.setData({ saving: false });
    }
  },

  startCountdown() {
    this.clearCountdownTimer();
    this.setData({ countdown: 60 });
    countdownTimer = setInterval(() => {
      const next = this.data.countdown - 1;
      if (next <= 0) {
        this.clearCountdownTimer();
        this.setData({ countdown: 0 });
      } else {
        this.setData({ countdown: next });
      }
    }, 1000);
  },

  clearCountdownTimer() {
    if (countdownTimer !== null) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  },

  async onSendCodeTap() {
    if (this.data.sendingCode || this.data.countdown > 0) return;
    const phone = this.data.phone.trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的 11 位手机号', icon: 'none' });
      return;
    }
    this.setData({ sendingCode: true });
    try {
      await userApi.sendPhoneCode(phone);
      wx.showToast({ title: '验证码已发送', icon: 'none' });
      this.startCountdown();
    } catch {
      // 请求层已统一提示错误
    } finally {
      this.setData({ sendingCode: false });
    }
  },

  async onBindPhoneTap() {
    if (this.data.binding) return;
    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false });
      wx.showToast({ title: '请先登录', icon: 'none' });
      return;
    }
    const phone = this.data.phone.trim();
    const code = this.data.code.trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的 11 位手机号', icon: 'none' });
      return;
    }
    if (!code) {
      wx.showToast({ title: '请输入验证码', icon: 'none' });
      return;
    }

    this.setData({ binding: true });
    try {
      const updated = await userApi.bindPhone(phone, code);
      const safeUpdated = (updated || {}) as Partial<UserProfile>;
      const base = authStore.getUser();
      const merged: UserProfile = {
        ...(base || ({} as UserProfile)),
        ...safeUpdated,
        phone: safeUpdated.phone || phone,
        phone_mask: safeUpdated.phone_mask || maskPhone(safeUpdated.phone || phone),
      };
      authStore.setUser(merged);
      this.applyPhone(merged);
      this.clearCountdownTimer();
      this.setData({ code: '', countdown: 0 });
      wx.showToast({ title: '手机绑定成功', icon: 'success' });
    } catch {
      // 请求层已统一提示错误
    } finally {
      this.setData({ binding: false });
    }
  },

  onLoginTap() {
    authStore.requireLogin('/pages/profile/edit/index');
  },
});
