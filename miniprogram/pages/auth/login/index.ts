import { authApi } from '../../../services/api';
import { authStore } from '../../../store/auth';

const HOME_URL = '/pages/home/index';

const REDIRECT_WHITELIST: string[] = [
  '/pages/home/index',
  '/pages/specimen/',
  '/pages/science/',
  '/pages/collection/',
  '/pages/article/',
  '/pages/activity/',
  '/pages/announcement/',
  '/pages/visit/',
  '/pages/borrowing/',
  '/pages/notification/',
  '/pages/user/',
  '/pages/profile/',
  '/pages/mine/',
  '/pages/favorite/',
  '/pages/favorites/',
  '/pages/history/',
  '/pages/search/',
];

function sanitizeRedirect(raw: string): string {
  if (!raw) return '';
  let value = raw.trim();
  if (!value) return '';
  if (!value.startsWith('/pages/')) {
    try {
      value = decodeURIComponent(value);
    } catch {
      return '';
    }
  }
  if (
    !value.startsWith('/pages/') ||
    value.startsWith('//') ||
    value.includes('://') ||
    value.includes('..')
  ) {
    return '';
  }
  const path = value.split('?')[0];
  if (path.startsWith('/pages/auth/')) return '';
  const allowed = REDIRECT_WHITELIST.some((prefix) =>
    prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix
  );
  return allowed ? value : '';
}

function getWechatCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    wx.login({
      success: (res) => {
        if (res.code) {
          resolve(res.code);
        } else {
          reject(new Error('未能获取微信登录凭证，请重试'));
        }
      },
      fail: () => {
        reject(new Error('微信授权失败，请重试'));
      },
    });
  });
}

function getErrorMessage(err: any, fallback: string): string {
  if (!err) return fallback;
  if (typeof err === 'string') return err.trim() || fallback;
  if (typeof err.message === 'string' && err.message.trim()) return err.message.trim();
  if (typeof err.errMsg === 'string' && err.errMsg.trim()) return err.errMsg.trim();
  if (err.data && typeof err.data.message === 'string' && err.data.message.trim()) {
    return err.data.message.trim();
  }
  return fallback;
}

Page({
  data: {
    agreed: false,
    loggingIn: false,
    redirect: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    const redirect = typeof options.redirect === 'string' ? sanitizeRedirect(options.redirect) : '';
    this.setData({ redirect });
  },

  onToggleAgree() {
    this.setData({ agreed: !this.data.agreed });
  },

  onOpenLegal(e: WechatMiniprogram.TouchEvent) {
    const tab = e.currentTarget.dataset.tab === 'privacy' ? 'privacy' : 'tos';
    wx.navigateTo({
      url: `/pages/legal/index?tab=${tab}`,
      fail: () => {
        wx.showToast({ title: '页面打开失败，请稍后重试', icon: 'none' });
      },
    });
  },

  onSkipTap() {
    wx.switchTab({
      url: HOME_URL,
      fail: () => {
        wx.showToast({ title: '页面打开失败，请稍后重试', icon: 'none' });
      },
    });
  },

  async onLoginTap() {
    if (this.data.loggingIn) return;
    if (!this.data.agreed) {
      wx.showToast({ title: '请先阅读并同意用户服务协议和隐私政策', icon: 'none' });
      return;
    }

    this.setData({ loggingIn: true });
    try {
      const code = await getWechatCode();
      const res = await authApi.wechatLogin(code);
      authStore.setSession(res.token, res.expires_at, res.user || null);
      wx.showToast({ title: '登录成功', icon: 'success' });
      this.navigateAfterLogin();
    } catch (err: any) {
      wx.showToast({ title: getErrorMessage(err, '登录失败，请稍后重试'), icon: 'none' });
    } finally {
      this.setData({ loggingIn: false });
    }
  },

  navigateAfterLogin() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }

    const redirect = sanitizeRedirect(this.data.redirect);
    if (redirect) {
      if (redirect === HOME_URL) {
        wx.switchTab({ url: HOME_URL });
      } else {
        wx.redirectTo({
          url: redirect,
          fail: () => {
            const redirectPath = redirect.split('?')[0];
            wx.switchTab({
              url: redirectPath,
              fail: () => {
                wx.switchTab({ url: HOME_URL });
              },
            });
          },
        });
      }
      return;
    }

    wx.switchTab({
      url: HOME_URL,
      fail: () => {
        wx.showToast({ title: '页面打开失败，请稍后重试', icon: 'none' });
      },
    });
  },
});
