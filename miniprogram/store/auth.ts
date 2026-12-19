export interface UserProfile {
  id: number;
  nickname: string | null;
  avatar_url: string | null;
  real_name: string | null;
  identity_type: 'student' | 'teacher' | 'other_campus' | null;
  identity_type_label?: string | null;
  student_staff_no: string | null;
  college: string | null;
  phone: string | null;
  phone_mask?: string | null;
  status: 'active' | 'disabled';
}

const TOKEN_KEY = 'museum_mini_token';
const EXPIRES_KEY = 'museum_mini_token_expires_at';
const USER_KEY = 'museum_mini_user';
const VISITOR_KEY = 'museum_visitor_id';

export const IDENTITY_LABELS: Record<string, string> = {
  student: '在校学生',
  teacher: '教职工',
  other_campus: '其他校园人员',
};

class AuthStore {
  private token: string = '';
  private expiresAt: string = '';
  private user: UserProfile | null = null;
  private visitorId: string = '';

  restore(): void {
    try {
      this.token = (wx.getStorageSync(TOKEN_KEY) as string) || '';
      this.expiresAt = (wx.getStorageSync(EXPIRES_KEY) as string) || '';
      const rawUser = wx.getStorageSync(USER_KEY);
      this.user = rawUser ? (rawUser as UserProfile) : null;
      this.visitorId = (wx.getStorageSync(VISITOR_KEY) as string) || '';

      if (this.token && this.expiresAt && new Date(this.expiresAt).getTime() <= Date.now()) {
        this.clearSession();
      }
    } catch {
      this.clearSession();
    }
  }

  getToken(): string {
    return this.token;
  }

  isLoggedIn(): boolean {
    return Boolean(this.token);
  }

  getUser(): UserProfile | null {
    return this.user;
  }

  setSession(token: string, expiresAt: string, user: UserProfile | null): void {
    this.token = token;
    this.expiresAt = expiresAt;
    this.user = user;
    try {
      wx.setStorageSync(TOKEN_KEY, token);
      wx.setStorageSync(EXPIRES_KEY, expiresAt);
      if (user) {
        wx.setStorageSync(USER_KEY, user);
      }
    } catch {
      // ignore storage write failures
    }
  }

  setUser(user: UserProfile): void {
    this.user = user;
    try {
      wx.setStorageSync(USER_KEY, user);
    } catch {
      // ignore
    }
  }

  clearSession(): void {
    this.token = '';
    this.expiresAt = '';
    this.user = null;
    try {
      wx.removeStorageSync(TOKEN_KEY);
      wx.removeStorageSync(EXPIRES_KEY);
      wx.removeStorageSync(USER_KEY);
    } catch {
      // ignore
    }
  }

  getVisitorId(): string {
    return this.visitorId;
  }

  setVisitorId(id: string): void {
    if (!id || id === this.visitorId) return;
    this.visitorId = id;
    try {
      wx.setStorageSync(VISITOR_KEY, id);
    } catch {
      // ignore
    }
  }

  requireLogin(redirectUrl?: string): boolean {
    if (this.isLoggedIn()) {
      return true;
    }
    const query = redirectUrl ? `?redirect=${encodeURIComponent(redirectUrl)}` : '';
    wx.navigateTo({ url: `/pages/auth/login/index${query}` });
    return false;
  }
}

export const authStore = new AuthStore();
