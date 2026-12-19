import { useCallback, useEffect, useState } from 'react';
import {
  CalendarOff,
  Clock,
  Lock,
  Pencil,
  Plus,
  Save,
  Settings2,
  Trash2,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthContext';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import {
  adminApi,
  type SystemSettings,
  type VisitClosedDate,
  type VisitTimeSlot,
} from '../services/adminApi';

const EMPTY_SLOT_FORM = {
  name: '',
  start_time: '',
  end_time: '',
  capacity: '20',
  description: '',
  sort_order: '0',
  is_enabled: true,
};

interface SlotFormState {
  name: string;
  start_time: string;
  end_time: string;
  capacity: string;
  description: string;
  sort_order: string;
  is_enabled: boolean;
}

type SlotFieldErrors = Partial<
  Record<'name' | 'start_time' | 'end_time' | 'capacity' | 'sort_order', string>
>;

interface SettingsFormState {
  museum_name: string;
  museum_intro: string;
  opening_hours: string;
  closed_day_note: string;
  address: string;
  contact_phone: string;
  advance_booking_days: string;
  max_reservation_people: string;
}

type SettingsFieldErrors = Partial<Record<keyof SettingsFormState, string>>;

const EMPTY_SETTINGS_FORM: SettingsFormState = {
  museum_name: '',
  museum_intro: '',
  opening_hours: '',
  closed_day_note: '',
  address: '',
  contact_phone: '',
  advance_booking_days: '7',
  max_reservation_people: '50',
};

function settingsToForm(settings: SystemSettings): SettingsFormState {
  return {
    museum_name: settings.museum_name ?? '',
    museum_intro: settings.museum_intro ?? '',
    opening_hours: settings.opening_hours ?? '',
    closed_day_note: settings.closed_day_note ?? '',
    address: settings.address ?? '',
    contact_phone: settings.contact_phone ?? '',
    advance_booking_days: String(settings.advance_booking_days ?? ''),
    max_reservation_people: String(settings.max_reservation_people ?? ''),
  };
}

function formatConflictError(error: unknown, conflictCode: number, fallback: string): string {
  const message = getApiErrorMessage(error, fallback);
  if (error instanceof ApiError && error.code === conflictCode) {
    return `${message}（错误码 ${conflictCode}）`;
  }
  return message;
}

function normalizeTime(value: string | undefined): string {
  if (!value) return '';
  return value.length >= 5 ? value.slice(0, 5) : value;
}

export function SettingsPage() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();

  const canViewSettings = hasPermission('system_setting.view');
  const canUpdateSettings = hasPermission('system_setting.update');
  const canViewSlots = hasPermission('visit_slot.view');
  const canCreateSlot = hasPermission('visit_slot.create');
  const canUpdateSlot = hasPermission('visit_slot.update');
  const canStatusSlot = hasPermission('visit_slot.status');
  const canViewClosedDates = hasPermission('visit_closed_date.view');
  const canCreateClosedDate = hasPermission('visit_closed_date.create');
  const canDeleteClosedDate = hasPermission('visit_closed_date.delete');

  const canAccess = hasAnyPermission([
    'system_setting.view',
    'visit_slot.view',
    'visit_closed_date.view',
  ]);

  /* ----------------------------- 场馆资料与预约规则 ----------------------------- */
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [settingsForm, setSettingsForm] = useState<SettingsFormState>(EMPTY_SETTINGS_FORM);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsActionError, setSettingsActionError] = useState<string | null>(null);
  const [settingsFieldErrors, setSettingsFieldErrors] = useState<SettingsFieldErrors>({});

  const loadSettings = useCallback(
    async (showLoading = true) => {
      if (!canViewSettings) {
        setSettings(null);
        setSettingsLoading(false);
        return;
      }
      if (showLoading) setSettingsLoading(true);
      setSettingsError(null);
      try {
        const data = await adminApi.systemSettings.get();
        setSettings(data);
        setSettingsForm(settingsToForm(data));
        setSettingsFieldErrors({});
      } catch (error) {
        setSettingsError(getApiErrorMessage(error, '场馆资料加载失败，请稍后重试'));
      } finally {
        if (showLoading) setSettingsLoading(false);
      }
    },
    [canViewSettings],
  );

  useEffect(() => {
    void loadSettings(true);
  }, [loadSettings]);

  const updateSettingsField = (field: keyof SettingsFormState, value: string) => {
    setSettingsForm((previous) => ({ ...previous, [field]: value }));
    setSettingsFieldErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const handleSaveSettings = async () => {
    if (!canUpdateSettings || settingsSaving) return;

    const errors: SettingsFieldErrors = {};
    const museumName = settingsForm.museum_name.trim();
    const museumIntro = settingsForm.museum_intro.trim();
    const openingHours = settingsForm.opening_hours.trim();
    const closedDayNote = settingsForm.closed_day_note.trim();
    const address = settingsForm.address.trim();
    const contactPhone = settingsForm.contact_phone.trim();
    const advanceDays = Number(settingsForm.advance_booking_days);
    const maxPeople = Number(settingsForm.max_reservation_people);

    if (!museumName) errors.museum_name = '请输入场馆名称';
    if (!museumIntro) errors.museum_intro = '请输入场馆简介';
    if (!openingHours) errors.opening_hours = '请输入开放时间';
    if (!address) errors.address = '请输入场馆地址';
    if (!contactPhone) errors.contact_phone = '请输入联系电话';
    if (
      !settingsForm.advance_booking_days.trim() ||
      !Number.isInteger(advanceDays) ||
      advanceDays < 1 ||
      advanceDays > 365
    ) {
      errors.advance_booking_days = '请输入 1–365 之间的整数天数';
    }
    if (
      !settingsForm.max_reservation_people.trim() ||
      !Number.isInteger(maxPeople) ||
      maxPeople < 1
    ) {
      errors.max_reservation_people = '请输入大于 0 的整数人数';
    }

    if (Object.keys(errors).length > 0) {
      setSettingsFieldErrors(errors);
      return;
    }

    setSettingsSaving(true);
    setSettingsActionError(null);
    setSettingsFieldErrors({});
    try {
      await adminApi.systemSettings.update({
        museum_name: museumName,
        museum_intro: museumIntro,
        opening_hours: openingHours,
        closed_day_note: closedDayNote || null,
        address,
        contact_phone: contactPhone,
        advance_booking_days: advanceDays,
        max_reservation_people: maxPeople,
      });
      toastSuccess('场馆资料已保存', '场馆资料与预约规则已更新');
      await loadSettings(false);
    } catch (error) {
      const message = getApiErrorMessage(error, '场馆资料保存失败，请稍后重试');
      const fieldErrors = getApiFieldErrors(error);
      const mapped: SettingsFieldErrors = {};
      (Object.keys(EMPTY_SETTINGS_FORM) as Array<keyof SettingsFormState>).forEach((field) => {
        const first = fieldErrors[field]?.[0];
        if (first) mapped[field] = first;
      });
      setSettingsFieldErrors(mapped);
      setSettingsActionError(message);
      toastError('场馆资料保存失败', message);
    } finally {
      setSettingsSaving(false);
    }
  };

  /* -------------------------------- 参观时间段 -------------------------------- */
  const [slots, setSlots] = useState<VisitTimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotActionError, setSlotActionError] = useState<string | null>(null);
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<VisitTimeSlot | null>(null);
  const [slotForm, setSlotForm] = useState<SlotFormState>(EMPTY_SLOT_FORM);
  const [slotFieldErrors, setSlotFieldErrors] = useState<SlotFieldErrors>({});
  const [slotFormError, setSlotFormError] = useState<string | null>(null);
  const [slotSaving, setSlotSaving] = useState(false);
  const [slotStatusUpdatingId, setSlotStatusUpdatingId] = useState<number | null>(null);

  const loadSlots = useCallback(
    async (showLoading = true) => {
      if (!canViewSlots) {
        setSlots([]);
        setSlotsLoading(false);
        return;
      }
      if (showLoading) setSlotsLoading(true);
      setSlotsError(null);
      try {
        const result = await adminApi.visitReservations.listTimeSlots({
          page: 1,
          page_size: 100,
        });
        setSlots(result.items ?? []);
      } catch (error) {
        setSlotsError(getApiErrorMessage(error, '参观时间段加载失败，请稍后重试'));
      } finally {
        if (showLoading) setSlotsLoading(false);
      }
    },
    [canViewSlots],
  );

  useEffect(() => {
    void loadSlots(true);
  }, [loadSlots]);

  const openCreateSlotModal = () => {
    setEditingSlot(null);
    setSlotForm(EMPTY_SLOT_FORM);
    setSlotFieldErrors({});
    setSlotFormError(null);
    setSlotActionError(null);
    setSlotModalOpen(true);
  };

  const openEditSlotModal = (slot: VisitTimeSlot) => {
    setEditingSlot(slot);
    setSlotForm({
      name: slot.name ?? '',
      start_time: normalizeTime(slot.start_time),
      end_time: normalizeTime(slot.end_time),
      capacity: String(slot.capacity ?? ''),
      description: slot.description ?? '',
      sort_order: String(slot.sort_order ?? 0),
      is_enabled: slot.is_enabled,
    });
    setSlotFieldErrors({});
    setSlotFormError(null);
    setSlotActionError(null);
    setSlotModalOpen(true);
  };

  const closeSlotModal = () => {
    if (slotSaving) return;
    setSlotModalOpen(false);
    setSlotFormError(null);
    setSlotFieldErrors({});
  };

  const updateSlotForm = <K extends keyof SlotFormState>(field: K, value: SlotFormState[K]) => {
    setSlotForm((previous) => ({ ...previous, [field]: value }));
    if (field !== 'description' && field !== 'is_enabled') {
      setSlotFieldErrors((previous) => {
        if (!previous[field as keyof SlotFieldErrors]) return previous;
        const next = { ...previous };
        delete next[field as keyof SlotFieldErrors];
        return next;
      });
    }
  };

  const handleSubmitSlot = async () => {
    if (slotSaving) return;
    if (editingSlot ? !canUpdateSlot : !canCreateSlot) return;

    const errors: SlotFieldErrors = {};
    const name = slotForm.name.trim();
    const startTime = slotForm.start_time.trim();
    const endTime = slotForm.end_time.trim();
    const capacity = Number(slotForm.capacity);
    const sortOrder = slotForm.sort_order.trim() === '' ? 0 : Number(slotForm.sort_order);

    if (!name) errors.name = '请输入时间段名称';
    if (!startTime) errors.start_time = '请选择开始时间';
    if (!endTime) errors.end_time = '请选择结束时间';
    if (startTime && endTime && startTime >= endTime) {
      errors.end_time = '结束时间必须晚于开始时间';
    }
    if (!slotForm.capacity.trim() || !Number.isInteger(capacity) || capacity < 1) {
      errors.capacity = '请输入大于 0 的整数容量';
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      errors.sort_order = '请输入不小于 0 的整数排序值';
    }

    if (Object.keys(errors).length > 0) {
      setSlotFieldErrors(errors);
      return;
    }

    setSlotSaving(true);
    setSlotFormError(null);
    setSlotActionError(null);
    try {
      const basePayload = {
        name,
        start_time: startTime,
        end_time: endTime,
        capacity,
        description: slotForm.description.trim() || undefined,
        sort_order: sortOrder,
      };
      if (editingSlot) {
        await adminApi.visitReservations.updateTimeSlot(editingSlot.id, basePayload);
        toastSuccess('参观时间段已更新', `「${name}」已保存`);
      } else {
        await adminApi.visitReservations.createTimeSlot({
          ...basePayload,
          is_enabled: slotForm.is_enabled,
        });
        toastSuccess('参观时间段已创建', `「${name}」已新增`);
      }
      setSlotModalOpen(false);
      setEditingSlot(null);
      await loadSlots(false);
    } catch (error) {
      const message = formatConflictError(
        error,
        40910,
        editingSlot ? '参观时间段更新失败，请稍后重试' : '参观时间段创建失败，请稍后重试',
      );
      setSlotFormError(message);
      setSlotActionError(message);
      toastError('时间段保存失败', message);
    } finally {
      setSlotSaving(false);
    }
  };

  const handleToggleSlotStatus = async (slot: VisitTimeSlot) => {
    if (!canStatusSlot || slotStatusUpdatingId !== null) return;
    setSlotStatusUpdatingId(slot.id);
    setSlotActionError(null);
    const nextEnabled = !slot.is_enabled;
    try {
      await adminApi.visitReservations.updateTimeSlotStatus(slot.id, {
        is_enabled: nextEnabled,
      });
      setSlots((previous) =>
        previous.map((item) =>
          item.id === slot.id ? { ...item, is_enabled: nextEnabled } : item,
        ),
      );
      toastSuccess(nextEnabled ? '时间段已启用' : '时间段已停用', slot.name);
    } catch (error) {
      const message = formatConflictError(error, 40910, '时间段状态更新失败，请稍后重试');
      setSlotActionError(message);
      toastError('状态更新失败', message);
    } finally {
      setSlotStatusUpdatingId(null);
    }
  };

  /* ------------------------------- 特殊闭馆日期 ------------------------------- */
  const [closedDates, setClosedDates] = useState<VisitClosedDate[]>([]);
  const [closedLoading, setClosedLoading] = useState(false);
  const [closedError, setClosedError] = useState<string | null>(null);
  const [closedActionError, setClosedActionError] = useState<string | null>(null);
  const [closedForm, setClosedForm] = useState({ closed_date: '', reason: '' });
  const [closedFieldErrors, setClosedFieldErrors] = useState<{
    closed_date?: string;
    reason?: string;
  }>({});
  const [closedCreating, setClosedCreating] = useState(false);
  const [closedDeleteTarget, setClosedDeleteTarget] = useState<VisitClosedDate | null>(null);
  const [closedDeleting, setClosedDeleting] = useState(false);

  const loadClosedDates = useCallback(
    async (showLoading = true) => {
      if (!canViewClosedDates) {
        setClosedDates([]);
        setClosedLoading(false);
        return;
      }
      if (showLoading) setClosedLoading(true);
      setClosedError(null);
      try {
        const result = await adminApi.visitReservations.listClosedDates({
          page: 1,
          page_size: 100,
        });
        setClosedDates(result.items ?? []);
      } catch (error) {
        setClosedError(getApiErrorMessage(error, '特殊闭馆日期加载失败，请稍后重试'));
      } finally {
        if (showLoading) setClosedLoading(false);
      }
    },
    [canViewClosedDates],
  );

  useEffect(() => {
    void loadClosedDates(true);
  }, [loadClosedDates]);

  const handleCreateClosedDate = async () => {
    if (!canCreateClosedDate || closedCreating) return;

    const errors: { closed_date?: string; reason?: string } = {};
    const closedDate = closedForm.closed_date.trim();
    const reason = closedForm.reason.trim();
    if (!closedDate) errors.closed_date = '请选择闭馆日期';
    if (!reason) errors.reason = '请输入闭馆原因';
    if (Object.keys(errors).length > 0) {
      setClosedFieldErrors(errors);
      return;
    }

    setClosedCreating(true);
    setClosedActionError(null);
    setClosedFieldErrors({});
    try {
      await adminApi.visitReservations.createClosedDate({
        closed_date: closedDate,
        reason,
      });
      setClosedForm({ closed_date: '', reason: '' });
      toastSuccess('闭馆日期已添加', `${closedDate} 已设置为特殊闭馆日期`);
      await loadClosedDates(false);
    } catch (error) {
      const message = formatConflictError(error, 40911, '特殊闭馆日期新增失败，请稍后重试');
      setClosedActionError(message);
      toastError('新增闭馆日期失败', message);
    } finally {
      setClosedCreating(false);
    }
  };

  const handleConfirmDeleteClosedDate = async () => {
    if (!closedDeleteTarget || !canDeleteClosedDate || closedDeleting) return;
    setClosedDeleting(true);
    setClosedActionError(null);
    try {
      await adminApi.visitReservations.deleteClosedDate(closedDeleteTarget.id);
      toastSuccess('闭馆日期已删除', `${closedDeleteTarget.closed_date} 已恢复可预约`);
      setClosedDeleteTarget(null);
      await loadClosedDates(false);
    } catch (error) {
      const message = formatConflictError(error, 40911, '特殊闭馆日期删除失败，请稍后重试');
      setClosedActionError(message);
      toastError('删除闭馆日期失败', message);
      setClosedDeleteTarget(null);
    } finally {
      setClosedDeleting(false);
    }
  };

  /* ---------------------------------- 渲染 ---------------------------------- */
  if (!canAccess) {
    return (
      <div className="space-y-6">
        <ForbiddenState description="当前账号无权查看系统设置、参观时间段或特殊闭馆日期配置。" />
      </div>
    );
  }

  const showRightPanel = canViewSlots || canViewClosedDates;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Settings2 className="h-5 w-5 text-primary" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-foreground">系统设置</h1>
        </div>
        <p className="mt-1 text-xs leading-[18px] text-muted-foreground">
          维护场馆资料、预约规则、参观时间段与特殊闭馆日期。
        </p>
      </div>

      <div
        className={
          showRightPanel
            ? 'grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]'
            : 'grid gap-6'
        }
      >
        {canViewSettings ? (
          <Card>
            <CardHeader className="gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle>场馆资料与预约规则</CardTitle>
                  <CardDescription>配置场馆基础信息与参观预约规则。</CardDescription>
                </div>
                {!canUpdateSettings ? (
                  <Badge variant="neutral" size="sm">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    只读
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {settingsLoading && !settings ? (
                <LoadingState compact title="正在加载场馆资料…" />
              ) : settingsError && !settings ? (
                <ErrorState
                  compact
                  description={settingsError}
                  onRetry={() => void loadSettings(true)}
                />
              ) : settings ? (
                <>
                  {settingsActionError ? (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
                    >
                      {settingsActionError}
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="场馆名称"
                      required
                      value={settingsForm.museum_name}
                      onChange={(event) => updateSettingsField('museum_name', event.target.value)}
                      error={settingsFieldErrors.museum_name}
                      disabled={!canUpdateSettings || settingsSaving}
                    />
                    <Input
                      label="联系电话"
                      required
                      value={settingsForm.contact_phone}
                      onChange={(event) => updateSettingsField('contact_phone', event.target.value)}
                      error={settingsFieldErrors.contact_phone}
                      disabled={!canUpdateSettings || settingsSaving}
                    />

                    <Textarea
                      label="场馆简介"
                      required
                      rows={4}
                      containerClassName="sm:col-span-2"
                      value={settingsForm.museum_intro}
                      onChange={(event) => updateSettingsField('museum_intro', event.target.value)}
                      error={settingsFieldErrors.museum_intro}
                      disabled={!canUpdateSettings || settingsSaving}
                    />

                    <Input
                      label="开放时间"
                      required
                      value={settingsForm.opening_hours}
                      onChange={(event) => updateSettingsField('opening_hours', event.target.value)}
                      error={settingsFieldErrors.opening_hours}
                      hint="例如：周二至周日 09:00-17:00，周一闭馆"
                      disabled={!canUpdateSettings || settingsSaving}
                    />
                    <Input
                      label="闭馆日说明"
                      value={settingsForm.closed_day_note}
                      onChange={(event) => updateSettingsField('closed_day_note', event.target.value)}
                      error={settingsFieldErrors.closed_day_note}
                      disabled={!canUpdateSettings || settingsSaving}
                    />

                    <Input
                      label="场馆地址"
                      required
                      containerClassName="sm:col-span-2"
                      value={settingsForm.address}
                      onChange={(event) => updateSettingsField('address', event.target.value)}
                      error={settingsFieldErrors.address}
                      disabled={!canUpdateSettings || settingsSaving}
                    />

                    <Input
                      label="可提前预约天数"
                      required
                      type="number"
                      min={1}
                      max={365}
                      value={settingsForm.advance_booking_days}
                      onChange={(event) =>
                        updateSettingsField('advance_booking_days', event.target.value)
                      }
                      error={settingsFieldErrors.advance_booking_days}
                      disabled={!canUpdateSettings || settingsSaving}
                    />
                    <Input
                      label="单次预约人数上限"
                      required
                      type="number"
                      min={1}
                      value={settingsForm.max_reservation_people}
                      onChange={(event) =>
                        updateSettingsField('max_reservation_people', event.target.value)
                      }
                      error={settingsFieldErrors.max_reservation_people}
                      disabled={!canUpdateSettings || settingsSaving}
                    />

                    <div className="sm:col-span-2 rounded-md border border-outline-variant bg-surface-low px-3 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Lock
                              className="h-3.5 w-3.5 text-outline"
                              aria-hidden="true"
                            />
                            <p className="text-xs font-medium text-foreground">
                              预约提醒提前小时数
                            </p>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            部署配置只读，不可在后台修改
                          </p>
                        </div>
                        <Badge variant="neutral">
                          {settings.reminder_advance_hours} 小时
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
                    <p className="text-xs text-muted-foreground">
                      {canUpdateSettings
                        ? '保存后立即生效。'
                        : '当前账号无编辑场馆资料权限，仅可查看。'}
                    </p>
                    {canUpdateSettings ? (
                      <Button
                        leftIcon={<Save className="h-4 w-4" />}
                        loading={settingsSaving}
                        onClick={() => void handleSaveSettings()}
                      >
                        保存设置
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {showRightPanel ? (
          <div className="min-w-0 space-y-6">
            {canViewSlots ? (
              <Card>
                <CardHeader className="gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                        参观时间段
                      </CardTitle>
                      <CardDescription>
                        维护开放预约的时间段、容量、排序与启用状态。
                      </CardDescription>
                    </div>
                    {canCreateSlot ? (
                      <Button
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={openCreateSlotModal}
                      >
                        新增时间段
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  {slotActionError ? (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
                    >
                      {slotActionError}
                    </div>
                  ) : null}

                  {slotsLoading && slots.length === 0 ? (
                    <LoadingState compact title="正在加载参观时间段…" />
                  ) : slotsError && slots.length === 0 ? (
                    <ErrorState
                      compact
                      description={slotsError}
                      onRetry={() => void loadSlots(true)}
                    />
                  ) : slots.length === 0 ? (
                    <EmptyState compact description="暂未配置参观时间段。" />
                  ) : (
                    <div className="space-y-2">
                      {slots.map((slot) => (
                        <div
                          key={slot.id}
                          className="rounded-md border border-outline-variant bg-surface-low px-3 py-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-foreground">
                                  {slot.name}
                                </span>
                                <Badge variant={slot.is_enabled ? 'success' : 'neutral'} size="sm">
                                  {slot.is_enabled ? '已启用' : '已停用'}
                                </Badge>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <span>
                                  {normalizeTime(slot.start_time)} – {normalizeTime(slot.end_time)}
                                </span>
                                <span>容量 {slot.capacity} 人</span>
                                <span>排序 {slot.sort_order}</span>
                              </div>
                              {slot.description ? (
                                <p className="text-xs leading-[18px] text-muted-foreground">
                                  {slot.description}
                                </p>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {canUpdateSlot ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => openEditSlotModal(slot)}
                                >
                                  编辑
                                </Button>
                              ) : null}
                              {canStatusSlot ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  loading={slotStatusUpdatingId === slot.id}
                                  disabled={
                                    slotStatusUpdatingId !== null &&
                                    slotStatusUpdatingId !== slot.id
                                  }
                                  onClick={() => void handleToggleSlotStatus(slot)}
                                >
                                  {slot.is_enabled ? '停用' : '启用'}
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}

            {canViewClosedDates ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarOff className="h-4 w-4 text-primary" aria-hidden="true" />
                    特殊闭馆日期
                  </CardTitle>
                  <CardDescription>
                    设置临时闭馆日期，闭馆当日不接受参观预约。
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  {closedActionError ? (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
                    >
                      {closedActionError}
                    </div>
                  ) : null}

                  {canCreateClosedDate ? (
                    <div className="rounded-md border border-outline-variant bg-surface-low p-3">
                      <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-start">
                        <Input
                          label="闭馆日期"
                          required
                          type="date"
                          value={closedForm.closed_date}
                          onChange={(event) => {
                            const value = event.target.value;
                            setClosedForm((previous) => ({
                              ...previous,
                              closed_date: value,
                            }));
                            setClosedFieldErrors((previous) => {
                              if (!previous.closed_date) return previous;
                              const next = { ...previous };
                              delete next.closed_date;
                              return next;
                            });
                          }}
                          error={closedFieldErrors.closed_date}
                          disabled={closedCreating}
                        />
                        <Input
                          label="闭馆原因"
                          required
                          value={closedForm.reason}
                          onChange={(event) => {
                            const value = event.target.value;
                            setClosedForm((previous) => ({ ...previous, reason: value }));
                            setClosedFieldErrors((previous) => {
                              if (!previous.reason) return previous;
                              const next = { ...previous };
                              delete next.reason;
                              return next;
                            });
                          }}
                          error={closedFieldErrors.reason}
                          disabled={closedCreating}
                        />
                        <div className="pt-0 sm:pt-[26px]">
                          <Button
                            className="w-full sm:w-auto"
                            leftIcon={<Plus className="h-4 w-4" />}
                            loading={closedCreating}
                            onClick={() => void handleCreateClosedDate()}
                          >
                            添加日期
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {closedLoading && closedDates.length === 0 ? (
                    <LoadingState compact title="正在加载特殊闭馆日期…" />
                  ) : closedError && closedDates.length === 0 ? (
                    <ErrorState
                      compact
                      description={closedError}
                      onRetry={() => void loadClosedDates(true)}
                    />
                  ) : closedDates.length === 0 ? (
                    <EmptyState compact description="暂未设置特殊闭馆日期。" />
                  ) : (
                    <div className="space-y-2">
                      {closedDates.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-low px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="numeric-tabular text-sm font-medium text-foreground">
                                {item.closed_date}
                              </span>
                              <Badge variant="warning" size="sm">
                                闭馆
                              </Badge>
                            </div>
                            <p className="mt-1 text-xs leading-[18px] text-muted-foreground">
                              {item.reason || '未填写闭馆原因'}
                            </p>
                          </div>
                          {canDeleteClosedDate ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:bg-destructive-container"
                              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setClosedActionError(null);
                                setClosedDeleteTarget(item);
                              }}
                            >
                              删除
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>

      <Modal
        open={slotModalOpen}
        onClose={closeSlotModal}
        title={editingSlot ? '编辑参观时间段' : '新增参观时间段'}
        description="设置开放预约的时间段名称、起止时间、容量与排序。"
        size="md"
        dismissible={!slotSaving}
        footer={
          <>
            <Button variant="outline" onClick={closeSlotModal} disabled={slotSaving}>
              取消
            </Button>
            <Button
              leftIcon={<Save className="h-4 w-4" />}
              loading={slotSaving}
              onClick={() => void handleSubmitSlot()}
            >
              {editingSlot ? '保存修改' : '创建时间段'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {slotFormError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
            >
              {slotFormError}
            </div>
          ) : null}

          <Input
            label="时间段名称"
            required
            placeholder="例如：上午第一场"
            value={slotForm.name}
            onChange={(event) => updateSlotForm('name', event.target.value)}
            error={slotFieldErrors.name}
            disabled={slotSaving}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="开始时间"
              required
              type="time"
              value={slotForm.start_time}
              onChange={(event) => updateSlotForm('start_time', event.target.value)}
              error={slotFieldErrors.start_time}
              disabled={slotSaving}
            />
            <Input
              label="结束时间"
              required
              type="time"
              value={slotForm.end_time}
              onChange={(event) => updateSlotForm('end_time', event.target.value)}
              error={slotFieldErrors.end_time}
              disabled={slotSaving}
            />
            <Input
              label="每场容量（人）"
              required
              type="number"
              min={1}
              value={slotForm.capacity}
              onChange={(event) => updateSlotForm('capacity', event.target.value)}
              error={slotFieldErrors.capacity}
              disabled={slotSaving}
            />
            <Input
              label="排序值"
              type="number"
              min={0}
              value={slotForm.sort_order}
              onChange={(event) => updateSlotForm('sort_order', event.target.value)}
              error={slotFieldErrors.sort_order}
              hint="数值越小越靠前"
              disabled={slotSaving}
            />
          </div>

          <Textarea
            label="时间段说明"
            rows={3}
            value={slotForm.description}
            onChange={(event) => updateSlotForm('description', event.target.value)}
            disabled={slotSaving}
          />

          {!editingSlot ? (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={slotForm.is_enabled}
                onChange={(event) => updateSlotForm('is_enabled', event.target.checked)}
                disabled={slotSaving}
              />
              创建后立即启用该时间段
            </label>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(closedDeleteTarget)}
        onClose={() => {
          if (!closedDeleting) setClosedDeleteTarget(null);
        }}
        title="删除特殊闭馆日期"
        description="删除后该日期将恢复可预约，确定继续吗？"
        size="sm"
        dismissible={!closedDeleting}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setClosedDeleteTarget(null)}
              disabled={closedDeleting}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={closedDeleting}
              onClick={() => void handleConfirmDeleteClosedDate()}
            >
              确认删除
            </Button>
          </>
        }
      >
        {closedDeleteTarget ? (
          <div className="rounded-md border border-outline-variant bg-surface-low px-3 py-3">
            <p className="numeric-tabular text-sm font-medium text-foreground">
              {closedDeleteTarget.closed_date}
            </p>
            <p className="mt-1 text-xs leading-[18px] text-muted-foreground">
              {closedDeleteTarget.reason || '未填写闭馆原因'}
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default SettingsPage;
