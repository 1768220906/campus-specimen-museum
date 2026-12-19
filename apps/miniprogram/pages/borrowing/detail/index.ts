import { borrowingApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import {
  BORROWING_STATUS_MAP,
  PURPOSE_TYPE_MAP,
  formatDate,
  formatDateTime,
  resolveMediaUrl,
} from '../../../utils/format';

const STATUS_DESC: Record<string, string> = {
  pending_review: '申请已提交，请等待管理员审核',
  pending_lend: '审核已通过，请按约定时间到馆领取标本',
  rejected: '申请未通过，请查看审核说明',
  cancelled: '借用申请已撤回',
  lent: '标本已借出，请按时归还',
  partially_returned: '部分标本已归还，请留意剩余归还期限',
  overdue: '已超过预计归还日期，请尽快归还',
  returned: '标本已全部归还，本次借用已完成',
};

function looksLikeImage(name: string, mime: string, url: string): boolean {
  if (mime && mime.toLowerCase().indexOf('image/') === 0) return true;
  const clean = (name || url || '').split('?')[0].toLowerCase();
  return /\.(jpe?g|png|gif|webp|bmp|heic)$/.test(clean);
}

function normalizeAttachment(raw: any, index: number): Record<string, any> {
  const a = raw || {};
  const name = a.file_name || a.name || a.original_name || a.filename || `证明材料 ${index + 1}`;
  const url = resolveMediaUrl(a.file_url || a.url || a.path || '');
  const mime = a.mime_type || a.content_type || a.file_type || '';
  return {
    key: String(a.id !== undefined && a.id !== null ? a.id : `att-${index}`),
    id: a.id,
    name,
    url,
    mime,
    created_at: formatDateTime(a.created_at || a.uploaded_at),
    is_image: looksLikeImage(name, mime, url),
  };
}

function normalizeRecord(raw: any, index: number, kind: 'lend' | 'return'): Record<string, any> {
  if (typeof raw === 'string') {
    return {
      key: `${kind}-${index}`,
      quantity: '-',
      time: raw,
      operator: '',
      note: '',
    };
  }
  const r = raw || {};
  return {
    key: String(r.id !== undefined && r.id !== null ? r.id : `${kind}-${index}`),
    quantity:
      r.quantity !== undefined && r.quantity !== null
        ? r.quantity
        : (r.count !== undefined && r.count !== null
          ? r.count
          : (r.return_quantity !== undefined && r.return_quantity !== null ? r.return_quantity : '-')),
    time: formatDateTime(r.lent_at || r.returned_at || r.operated_at || r.created_at || r.time || r.date),
    operator:
      r.operator_name ||
      r.handler_name ||
      r.lender_name ||
      r.returner_name ||
      r.user_name ||
      r.operator ||
      r.created_by_name ||
      '',
    note: r.remark || r.note || r.condition_note || r.description || '',
  };
}

function normalizeDetail(raw: any, fallbackId: number) {
  const d = raw || {};
  const specimen = d.specimen || {};
  const status = d.status || 'pending_review';
  const meta = BORROWING_STATUS_MAP[status] || { label: status, tone: 'muted' };
  const specimenId =
    d.specimen_id !== undefined && d.specimen_id !== null
      ? d.specimen_id
      : (specimen.id !== undefined && specimen.id !== null ? specimen.id : '');
  const coverPath =
    specimen.cover_url ||
    specimen.cover_image_url ||
    specimen.cover_image ||
    specimen.cover ||
    d.specimen_cover_url ||
    d.cover_url ||
    '';
  const purposeType = d.purpose_type || '';
  const purposeLabel =
    PURPOSE_TYPE_MAP[purposeType] || d.purpose_type_label || purposeType || '-';
  const reviewNote = d.review_note || d.review_remark || d.audit_note || d.review_comment || '';
  const reviewer = d.reviewer_name || d.reviewed_by_name || d.auditor_name || '';
  const reviewedAtText = formatDateTime(d.reviewed_at || d.audit_time);

  const rawAttachments = d.attachments || d.proof_attachments || d.proofs || [];
  const attachments = (Array.isArray(rawAttachments) ? rawAttachments : []).map(normalizeAttachment);

  const rawLendRecords = d.lend_records || d.lendRecords || d.lending_records || d.lends || [];
  const rawReturnRecords = d.return_records || d.returnRecords || d.returns || [];
  const lendRecords = (Array.isArray(rawLendRecords) ? rawLendRecords : [])
    .map((item: any, index: number) => normalizeRecord(item, index, 'lend'));
  const returnRecords = (Array.isArray(rawReturnRecords) ? rawReturnRecords : [])
    .map((item: any, index: number) => normalizeRecord(item, index, 'return'));

  const detail = {
    id: d.id !== undefined && d.id !== null ? d.id : fallbackId,
    borrowing_no: d.borrowing_no || d.no || '—',
    status,
    status_label: meta.label,
    status_tone: meta.tone,
    status_desc: STATUS_DESC[status] || '',
    specimen_id: specimenId,
    specimen_name: specimen.name || d.specimen_name || '未知标本',
    specimen_code: specimen.code || d.specimen_code || '',
    specimen_cover: resolveMediaUrl(coverPath),
    request_quantity:
      d.request_quantity !== undefined && d.request_quantity !== null
        ? d.request_quantity
        : (d.quantity !== undefined && d.quantity !== null ? d.quantity : '-'),
    purpose_type: purposeType,
    purpose_label: purposeLabel,
    purpose_detail: d.purpose_detail || '',
    planned_date: formatDate(d.planned_borrow_date),
    expected_date: formatDate(d.expected_return_date),
    contact_name: d.contact_name || '-',
    contact_phone: d.contact_phone || '-',
    created_at_text: formatDateTime(d.created_at || d.createdAt || d.submitted_at),
    cancel_reason: d.cancel_reason || '',
    review_note: reviewNote,
    review_text: reviewNote || (status === 'pending_review' ? '等待管理员审核' : '暂无审核备注'),
    reviewer_name: reviewer,
    reviewed_at_text: reviewedAtText,
    has_review_meta: Boolean(reviewer || reviewedAtText !== '-'),
  };

  return {
    detail,
    attachments,
    lendRecords,
    returnRecords,
    canEdit: status === 'pending_review',
  };
}

Page({
  data: {
    id: 0,
    loading: true,
    error: '',
    loaded: false,
    detail: null as any,
    attachments: [] as any[],
    lendRecords: [] as any[],
    returnRecords: [] as any[],
    canEdit: false,
    uploading: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const rawId = (options && (options.id || options.borrowingId || options.borrowing_id)) || '';
    const parsedId = Number(rawId);
    if (!Number.isFinite(parsedId) || parsedId <= 0) {
      this.setData({ loading: false, error: '缺少借用单编号，无法查看详情' });
      return;
    }
    this.setData({ id: parsedId });
    if (!authStore.requireLogin(`/pages/borrowing/detail/index?id=${parsedId}`)) return;
    this.loadDetail();
  },

  async loadDetail(silent = false) {
    if (!silent) {
      this.setData({ loading: true, error: '' });
    }
    try {
      const res = await borrowingApi.getDetail(this.data.id);
      const normalized = normalizeDetail(res, this.data.id);
      this.setData({
        detail: normalized.detail,
        attachments: normalized.attachments,
        lendRecords: normalized.lendRecords,
        returnRecords: normalized.returnRecords,
        canEdit: normalized.canEdit,
        loading: false,
        error: '',
        loaded: true,
      });
    } catch (err: any) {
      if (silent) {
        wx.showToast({
          title: (err && err.message) || '刷新详情失败',
          icon: 'none',
        });
      } else {
        this.setData({
          loading: false,
          loaded: true,
          error: (err && err.message) || '借用详情加载失败，请稍后重试',
        });
      }
    }
  },

  onRetryLoad() {
    this.loadDetail();
  },

  onSpecimenTap() {
    const detail = this.data.detail;
    if (!detail || !detail.specimen_id) return;
    wx.navigateTo({ url: `/pages/specimen/detail/index?id=${detail.specimen_id}` });
  },

  onUploadAttachment() {
    if (!this.data.canEdit || this.data.uploading) return;
    wx.chooseMedia({
      count: 3,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const tempFiles = res.tempFiles || [];
        const paths: string[] = [];
        tempFiles.forEach((file: any) => {
          if (file && file.tempFilePath) paths.push(file.tempFilePath);
        });
        if (paths.length) {
          this.uploadFiles(paths);
        }
      },
    });
  },

  async uploadFiles(paths: string[]) {
    if (this.data.uploading) return;
    this.setData({ uploading: true });
    wx.showLoading({ title: '上传中...', mask: true });

    let failed = 0;
    for (let i = 0; i < paths.length; i += 1) {
      try {
        await borrowingApi.uploadAttachment(this.data.id, paths[i]);
      } catch (err) {
        failed += 1;
      }
    }

    wx.hideLoading();
    this.setData({ uploading: false });
    if (failed > 0) {
      wx.showToast({
        title: failed === paths.length ? '附件上传失败，请稍后重试' : `${failed} 个附件上传失败`,
        icon: 'none',
      });
    } else {
      wx.showToast({ title: '附件已上传', icon: 'success' });
    }
    await this.loadDetail(true);
  },

  onAttachmentTap(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.attachments[index];
    if (!item || !item.url) {
      wx.showToast({ title: '附件地址无效', icon: 'none' });
      return;
    }
    if (item.is_image) {
      const urls: string[] = [];
      this.data.attachments.forEach((att: any) => {
        if (att && att.is_image && att.url) urls.push(att.url);
      });
      wx.previewImage({
        current: item.url,
        urls: urls.length ? urls : [item.url],
      });
      return;
    }
    wx.showLoading({ title: '打开中...' });
    wx.downloadFile({
      url: item.url,
      success: (res) => {
        wx.hideLoading();
        if (res.statusCode === 200 && res.tempFilePath) {
          wx.openDocument({
            filePath: res.tempFilePath,
            showMenu: true,
            fail: () => {
              wx.showToast({ title: '无法打开该附件', icon: 'none' });
            },
          });
        } else {
          wx.showToast({ title: '附件下载失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: '附件下载失败', icon: 'none' });
      },
    });
  },

  onDeleteAttachment(e: any) {
    if (!this.data.canEdit) return;
    const attachmentId = Number(e.currentTarget.dataset.id);
    if (!attachmentId) return;
    wx.showModal({
      title: '删除附件',
      content: '确定要删除该证明材料吗？',
      confirmText: '删除',
      confirmColor: '#BA1A1A',
      success: (modalRes) => {
        if (!modalRes.confirm) return;
        this.doDeleteAttachment(attachmentId);
      },
    });
  },

  async doDeleteAttachment(attachmentId: number) {
    wx.showLoading({ title: '删除中...', mask: true });
    try {
      await borrowingApi.deleteAttachment(this.data.id, attachmentId);
      wx.hideLoading();
      wx.showToast({ title: '附件已删除', icon: 'success' });
      await this.loadDetail(true);
    } catch (err: any) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || '删除失败，请稍后重试',
        icon: 'none',
      });
    }
  },

  onCancelBorrowing() {
    if (!this.data.canEdit) return;
    wx.showModal({
      title: '撤回申请',
      content: '确定要撤回这条借用申请吗？撤回后不可恢复。',
      confirmText: '撤回',
      confirmColor: '#BA1A1A',
      success: (modalRes) => {
        if (!modalRes.confirm) return;
        this.doCancel();
      },
    });
  },

  async doCancel() {
    wx.showLoading({ title: '撤回中...', mask: true });
    try {
      await borrowingApi.cancel(this.data.id);
      wx.hideLoading();
      wx.showToast({ title: '已撤回申请', icon: 'success' });
      await this.loadDetail(true);
    } catch (err: any) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || '撤回失败，请稍后重试',
        icon: 'none',
      });
    }
  },
});
