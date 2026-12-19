import { specimenApi, borrowingApi } from '../../../services/api';
import { generateIdempotencyKey } from '../../../services/request';
import { authStore } from '../../../store/auth';
import { PURPOSE_TYPE_MAP, resolveMediaUrl } from '../../../utils/format';

const PURPOSE_TYPES = ['teaching', 'research', 'campus_display', 'other'];

function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

Page({
  data: {
    specimenId: 0,
    loading: true,
    loadError: '',
    submitting: false,
    specimen: null as any,
    quantity: 1,
    availableQuantity: 0,
    purposeOptions: PURPOSE_TYPES.map((value) => ({
      value,
      label: PURPOSE_TYPE_MAP[value] || value,
    })),
    purposeIndex: 0,
    purposeType: PURPOSE_TYPES[0] || 'teaching',
    purposeLabel: PURPOSE_TYPE_MAP[PURPOSE_TYPES[0] || 'teaching'] || '',
    purposeDetail: '',
    plannedBorrowDate: '',
    expectedReturnDate: '',
    today: todayStr(),
    contactName: '',
    contactPhone: '',
    proofImages: [] as string[],
    idempotencyKey: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    const rawId = options.specimenId || options.id || '';
    const parsedId = Number(rawId);
    const specimenId = Number.isFinite(parsedId) && parsedId > 0 ? parsedId : 0;
    const user = authStore.getUser();
    const contactName = (user && (user.real_name || user.nickname)) || '';
    const contactPhone = (user && user.phone) || '';

    this.setData({
      specimenId,
      idempotencyKey: generateIdempotencyKey('brw'),
      contactName,
      contactPhone,
    });

    if (!specimenId) {
      this.setData({ loading: false, loadError: '缺少标本编号，无法发起借用申请' });
      return;
    }
    this.loadSpecimen();
  },

  async loadSpecimen() {
    this.setData({ loading: true, loadError: '' });
    try {
      const res = await specimenApi.getDetail(this.data.specimenId);
      const detail = res || {};
      const rawAvailable = Number(detail.available_quantity);
      const availableQuantity = Number.isFinite(rawAvailable) ? Math.max(0, rawAvailable) : 0;
      let coverPath = '';
      const coverCandidate =
        detail.cover_url ||
        detail.cover_image_url ||
        detail.cover_image ||
        detail.cover ||
        '';
      if (typeof coverCandidate === 'string' && coverCandidate) {
        coverPath = coverCandidate;
      } else if (Array.isArray(detail.images) && detail.images.length > 0) {
        const first = detail.images[0];
        if (typeof first === 'string') {
          coverPath = first;
        } else if (first && typeof first === 'object') {
          coverPath = first.url || first.image_url || first.file_url || '';
        }
      }

      const specimen = {
        id: detail.id || this.data.specimenId,
        code: detail.code || detail.specimen_code || '',
        name: detail.name || detail.specimen_name || '标本',
        cover: resolveMediaUrl(coverPath),
        available_quantity: availableQuantity,
      };

      this.setData({
        specimen,
        availableQuantity,
        quantity: availableQuantity > 0 ? 1 : 0,
        loading: false,
      });
    } catch (err: any) {
      this.setData({
        loading: false,
        loadError: (err && err.message) || '标本信息加载失败，请稍后重试',
      });
    }
  },

  onRetryLoad() {
    this.loadSpecimen();
  },

  onDecrease() {
    if (this.data.availableQuantity <= 0) return;
    const next = Math.max(1, this.data.quantity - 1);
    if (next !== this.data.quantity) {
      this.setData({ quantity: next });
    }
  },

  onIncrease() {
    const max = this.data.availableQuantity;
    if (max <= 0) return;
    const next = Math.min(max, this.data.quantity + 1);
    if (next !== this.data.quantity) {
      this.setData({ quantity: next });
    }
  },

  onPurposeChange(e: any) {
    const index = Number(e.detail.value);
    const option = this.data.purposeOptions[index];
    if (!option) return;
    this.setData({
      purposeIndex: index,
      purposeType: option.value,
      purposeLabel: option.label,
    });
  },

  onPurposeDetailInput(e: any) {
    this.setData({ purposeDetail: e.detail.value || '' });
  },

  onPlannedDateChange(e: any) {
    const plannedBorrowDate = e.detail.value;
    const updates: Record<string, any> = { plannedBorrowDate };
    if (this.data.expectedReturnDate && this.data.expectedReturnDate < plannedBorrowDate) {
      updates.expectedReturnDate = plannedBorrowDate;
    }
    this.setData(updates);
  },

  onExpectedDateChange(e: any) {
    this.setData({ expectedReturnDate: e.detail.value });
  },

  onContactNameInput(e: any) {
    this.setData({ contactName: e.detail.value || '' });
  },

  onContactPhoneInput(e: any) {
    this.setData({ contactPhone: e.detail.value || '' });
  },

  onChooseProof() {
    const remain = 3 - this.data.proofImages.length;
    if (remain <= 0) {
      wx.showToast({ title: '最多上传 3 张证明图片', icon: 'none' });
      return;
    }
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const tempFiles = res.tempFiles || [];
        const paths: string[] = [];
        tempFiles.forEach((file: any) => {
          if (file && file.tempFilePath) paths.push(file.tempFilePath);
        });
        if (!paths.length) return;
        this.setData({
          proofImages: this.data.proofImages.concat(paths).slice(0, 3),
        });
      },
    });
  },

  onPreviewProof(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const urls = this.data.proofImages;
    if (!urls.length) return;
    wx.previewImage({
      current: urls[index] || urls[0],
      urls,
    });
  },

  onRemoveProof(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const next = this.data.proofImages.slice();
    next.splice(index, 1);
    this.setData({ proofImages: next });
  },

  async onSubmit() {
    if (this.data.submitting) return;

    const redirectUrl = `/pages/borrowing/apply/index?specimenId=${this.data.specimenId}`;
    if (!authStore.requireLogin(redirectUrl)) return;

    const {
      specimen,
      availableQuantity,
      quantity,
      purposeType,
      purposeDetail,
      plannedBorrowDate,
      expectedReturnDate,
    } = this.data;
    const contactName = (this.data.contactName || '').trim();
    const contactPhone = (this.data.contactPhone || '').trim();

    if (!specimen || availableQuantity <= 0) {
      wx.showToast({ title: '当前标本暂无可借数量', icon: 'none' });
      return;
    }
    if (!quantity || quantity < 1 || quantity > availableQuantity) {
      wx.showToast({ title: `借用数量需在 1-${availableQuantity} 之间`, icon: 'none' });
      return;
    }
    if (!purposeType) {
      wx.showToast({ title: '请选择借用用途', icon: 'none' });
      return;
    }
    if (!plannedBorrowDate) {
      wx.showToast({ title: '请选择计划借用日期', icon: 'none' });
      return;
    }
    if (!expectedReturnDate) {
      wx.showToast({ title: '请选择预计归还日期', icon: 'none' });
      return;
    }
    if (expectedReturnDate < plannedBorrowDate) {
      wx.showToast({ title: '预计归还日期不能早于计划借用日期', icon: 'none' });
      return;
    }
    if (!contactName) {
      wx.showToast({ title: '请填写联系人姓名', icon: 'none' });
      return;
    }
    if (!/^1\d{10}$/.test(contactPhone)) {
      wx.showToast({ title: '请填写正确的 11 位手机号', icon: 'none' });
      return;
    }

    let idempotencyKey = this.data.idempotencyKey;
    if (!idempotencyKey) {
      idempotencyKey = generateIdempotencyKey('brw');
      this.setData({ idempotencyKey });
    }

    this.setData({ submitting: true });
    wx.showLoading({ title: '提交中...', mask: true });

    try {
      const res = await borrowingApi.create(
        {
          specimen_id: specimen.id || this.data.specimenId,
          request_quantity: quantity,
          purpose_type: purposeType,
          purpose_detail: (purposeDetail || '').trim() || undefined,
          planned_borrow_date: plannedBorrowDate,
          expected_return_date: expectedReturnDate,
          contact_name: contactName,
          contact_phone: contactPhone,
        },
        idempotencyKey
      );

      const borrowingId = Number(res && (res.id || res.borrowing_id));
      if (!borrowingId) {
        throw new Error('申请已提交，但未返回借用单编号');
      }

      const proofs = this.data.proofImages.slice();
      let failedUploads = 0;
      for (let i = 0; i < proofs.length; i += 1) {
        try {
          await borrowingApi.uploadAttachment(borrowingId, proofs[i]);
        } catch (uploadErr) {
          failedUploads += 1;
        }
      }

      wx.hideLoading();
      this.setData({
        submitting: false,
        proofImages: [],
        idempotencyKey: generateIdempotencyKey('brw'),
      });

      if (failedUploads > 0) {
        wx.showToast({
          title: `申请已提交，${failedUploads} 张证明上传失败`,
          icon: 'none',
          duration: 2200,
        });
      } else {
        wx.showToast({ title: '申请已提交', icon: 'success' });
      }

      setTimeout(() => {
        wx.redirectTo({ url: `/pages/borrowing/detail/index?id=${borrowingId}` });
      }, failedUploads > 0 ? 1200 : 450);
    } catch (err: any) {
      wx.hideLoading();
      this.setData({ submitting: false });
      wx.showToast({
        title: (err && err.message) || '提交失败，请稍后重试',
        icon: 'none',
      });
    }
  },
});
