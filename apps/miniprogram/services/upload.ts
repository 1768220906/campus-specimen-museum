import { ENV } from '../config/env';
import { authStore } from '../store/auth';
import { ApiEnvelope, ApiRequestError } from './request';

export interface UploadOptions {
  url: string;
  filePath: string;
  name?: string;
  formData?: Record<string, any>;
}

export function uploadFile<T = any>(options: UploadOptions): Promise<T> {
  const token = authStore.getToken();
  if (!token) {
    authStore.requireLogin();
    return Promise.reject(new ApiRequestError('请先登录', 40101, 401));
  }

  return new Promise<T>((resolve, reject) => {
    wx.uploadFile({
      url: `${ENV.apiBaseUrl}${options.url}`,
      filePath: options.filePath,
      name: options.name || 'file',
      formData: options.formData,
      header: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      timeout: 30000,
      success: (res) => {
        let body: ApiEnvelope<T> | null = null;
        try {
          body = JSON.parse(res.data) as ApiEnvelope<T>;
        } catch {
          body = null;
        }

        if (res.statusCode === 200 && body && body.code === 200) {
          resolve(body.data);
          return;
        }

        const code = body?.code ?? res.statusCode;
        const message = body?.message || '文件上传失败';
        if (code === 40101 || code === 40102) {
          authStore.clearSession();
        }
        wx.showToast({ title: message, icon: 'none', duration: 2200 });
        reject(new ApiRequestError(message, code, res.statusCode, body?.data ?? null, body?.request_id || ''));
      },
      fail: () => {
        const err = new ApiRequestError('文件上传失败，请检查网络', 0, 0);
        wx.showToast({ title: err.message, icon: 'none' });
        reject(err);
      },
    });
  });
}
