import { authApi } from '../../../services/api';
import { authStore } from '../../../store/auth';

const HOME_PAGE = '/pages/home/index';
const LOGIN_PAGE_PATH = '/pages/auth/login/index';
const REDIRECT_PATTERN = /^\/pages\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*(?:\?[^#\s]*)?$/;

const WHITELISTED_REDIRECT_PATHS: string[] = [
  HOME_PAGE,
  '/pages/notification/list/index',
  '/pages/visit/reservation-detail/index',
  '/pages/visit/reservation/index',
  '/pages/visit/list/index',
  '/pages/borrowing/detail/index',
  '/pages/borrowing/apply/index',
  '/pages/borrowing/list/index',
  '/pages/activity/detail/index',
  '/pages/activity/list/index',
  '/pages/activity/registrations/index',
  '/pages/specimen/list/index',
  '/pages/specimen/detail/index',
  '/pages/article/list/index',
  '/pages/article/detail/index',
  '/pages/announcement/list/index',
  '/pages/announcement/detail/index',
  '/pages/user/index',
  '/pages/user/profile/index',
  '/pages/user/favorites/index',
  '/pages/user/history/index',
  '/pages/legal/index',
];

interface LoginPageData {
  agreed: boolean;
  loggingIn: boolean;
  redirect: string;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function sanitizeRedirect(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (value.indexOf('..') >= 0 || value.indexOf('\\') >= 0 || value.indexOf('//') >= 0) {
    return '';
  }
  if (!REDIRECT_PATTERN.test(value)) return '';
  const path = value.split('?')[0];
  if (path === LOGIN_PAGE_PATH) return '';
  if (WHITELISTED_REDIRECT_PATHS.indexOf(path) < 0) return '';
  return value;
}

function getWechatLoginCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    wx.login({
      success: (res) => {
        if (res && res.code) {
          resolve(res.code);
        } else {
          reject(new Error('WECHAT_CODE_EMPTY'));
        }
      },
      fail: (err) => {
        reject(err);
      },
    });
  });
}

Page({
  data: {
    agreed: false,
    loggingIn: false,
    redirect: '',
  } as LoginPageData,

  onLoad(options: Record<string, string | undefined>) {
    const raw = options && options.redirect ? safeDecode(options.redirect) : '';
    this.setData({ redirect: sanitizeRedirect(raw) });
  },

  onToggleAgree() {
    this.setData({ agreed: !this.data.agreed });
  },

  onOpenTos() {
    wx.navigateTo({ url: '/pages/legal/index?tab=tos' });
  },

  onOpenPrivacy() {
    wx.navigateTo({ url: '/pages/legal/index?tab=privacy' });
  },

  onSkipLogin() {
    wx.switchTab({ url: HOME_PAGE });
  },

  async onWechatLogin(): Promise<void> {
    if (this.data.loggingIn) return;
    if (!this.data.agreed) {
      wx.showToast({
        title: '请先阅读并同意《用户服务协议》和《隐私政策》',
        icon: 'none',
        duration: 2200,
      });
      return;
    }

    this.setData({ loggingIn: true });
    try {
      const code = await getWechatLoginCode();
      const res = await authApi.wechatLogin(code);
      authStore.setSession(res.token, res.expires_at, res.user);
      wx.showToast({ title: '登录成功', icon: 'success', duration: 1000 });
      this.leaveLoginPage();
    } catch (err) {
      this.setData({ loggingIn: false });
      const errObj: any = err;
      const errMsg = errObj && errObj.errMsg ? String(errObj.errMsg) : '';
      const title = errMsg.indexOf('cancel') >= 0 ? '已取消登录' : '登录失败，请稍后重试';
      wx.showToast({ title, icon: 'none', duration: 2000 });
    }
  },

  leaveLoginPage(): void {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1,
        fail: () => {
          this.fallbackToHome();
        },
      });
      return;
    }

    const redirect = this.data.redirect;
    if (redirect && redirect.indexOf(LOGIN_PAGE_PATH) !== 0) {
      if (redirect === HOME_PAGE || redirect.indexOf(`${HOME_PAGE}?`) === 0) {
        wx.switchTab({
          url: HOME_PAGE,
          fail: () => {
            this.setData({ loggingIn: false });
          },
        });
        return;
      }
      wx.reLaunch({
        url: redirect,
        fail: () => {
          this.fallbackToHome();
        },
      });
      return;
    }

    this.fallbackToHome();
  },

  fallbackToHome(): void {
    this.setData({ loggingIn: false });
    wx.switchTab({ url: HOME_PAGE });
  },
});
