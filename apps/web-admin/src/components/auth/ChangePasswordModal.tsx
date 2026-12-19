import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import {
  ApiError,
  getApiErrorMessage,
  getApiFieldErrors,
} from '../../lib/http';
import { adminApi } from '../../services/adminApi';

export interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  dismissible?: boolean;
}

interface FieldErrors {
  current_password?: string;
  new_password?: string;
  new_password_confirmation?: string;
}

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{8,20}$/;

function validateFields(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!currentPassword) {
    errors.current_password = '请输入原密码';
  }

  if (!newPassword) {
    errors.new_password = '请输入新密码';
  } else if (!PASSWORD_PATTERN.test(newPassword)) {
    errors.new_password = '新密码必须为 8～20 位字母与数字组合';
  } else if (newPassword === currentPassword) {
    errors.new_password = '新密码不能与原密码相同';
  }

  if (!confirmPassword) {
    errors.new_password_confirmation = '请再次输入新密码';
  } else if (confirmPassword !== newPassword) {
    errors.new_password_confirmation = '两次输入的新密码不一致';
  }

  return errors;
}

export function ChangePasswordModal({
  open,
  onClose,
  dismissible = true,
}: ChangePasswordModalProps) {
  const { refreshMe, logout, mustChangePassword } = useAuth();
  const toast = useToast();
  const forced = !dismissible;

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setErrors({});
      setFormError('');
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');

    const nextErrors = validateFields(currentPassword, newPassword, confirmPassword);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await adminApi.auth.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });

      toast.success('密码修改成功', '新密码已生效，其他设备上的登录会话已全部失效。');

      try {
        await refreshMe();
      } catch {
        // The password is already changed; /auth/me will be re-fetched on the next navigation.
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (error) {
      const fieldErrors = getApiFieldErrors(error);
      const mapped: FieldErrors = {};
      if (fieldErrors.current_password?.[0]) {
        mapped.current_password = fieldErrors.current_password[0];
      }
      if (fieldErrors.new_password?.[0]) {
        mapped.new_password = fieldErrors.new_password[0];
      }
      if (fieldErrors.new_password_confirmation?.[0]) {
        mapped.new_password_confirmation = fieldErrors.new_password_confirmation[0];
      }

      if (Object.keys(mapped).length > 0) {
        setErrors(mapped);
      } else if (error instanceof ApiError && error.fieldErrors) {
        setFormError(getApiErrorMessage(error, '密码修改失败，请检查输入后重试'));
      } else {
        setFormError(getApiErrorMessage(error, '密码修改失败，请稍后重试'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForcedLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.info('已退出登录');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={forced ? () => undefined : onClose}
      dismissible={!forced}
      showClose={!forced}
      size="md"
      title={
        <span className="inline-flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" aria-hidden="true" />
          {forced ? '首次登录 · 请修改登录密码' : '修改登录密码'}
        </span>
      }
      description={
        forced
          ? '为保障馆藏数据安全，首次登录或密码被重置后必须修改密码，方可进入管理后台。'
          : '修改成功后当前会话保持登录，其他设备上的会话将被撤销。'
      }
      footer={
        <>
          {forced ? (
            <Button
              variant="ghost"
              loading={loggingOut}
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => void handleForcedLogout()}
              className="mr-auto"
            >
              退出登录
            </Button>
          ) : (
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              取消
            </Button>
          )}
          <Button
            type="submit"
            form="change-password-form"
            loading={submitting}
            leftIcon={<ShieldCheck className="h-4 w-4" />}
          >
            确认修改密码
          </Button>
        </>
      }
    >
      <form
        id="change-password-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        {forced && mustChangePassword ? (
          <div className="flex items-start gap-2 rounded-md border border-warning/25 bg-warning-container/60 px-3 py-2.5 text-xs leading-5 text-on-warning-container">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              当前账号处于初始密码或重置密码状态，需先完成密码修改。新密码须为 8～20 位字母与数字组合，且不能与原密码相同。
            </span>
          </div>
        ) : null}

        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
          >
            {formError}
          </div>
        ) : null}

        <Input
          label="原密码"
          type={showCurrent ? 'text' : 'password'}
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          placeholder="请输入当前登录密码"
          autoComplete="current-password"
          error={errors.current_password}
          disabled={submitting}
          rightAdornment={
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowCurrent((prev) => !prev)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-container hover:text-foreground"
              aria-label={showCurrent ? '隐藏原密码' : '显示原密码'}
            >
              {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />

        <Input
          label="新密码"
          type={showNew ? 'text' : 'password'}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          placeholder="8～20 位字母与数字组合"
          autoComplete="new-password"
          hint="8～20 位字母与数字组合，且不能与原密码相同"
          error={errors.new_password}
          disabled={submitting}
          rightAdornment={
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowNew((prev) => !prev)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-container hover:text-foreground"
              aria-label={showNew ? '隐藏新密码' : '显示新密码'}
            >
              {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />

        <Input
          label="确认新密码"
          type={showConfirm ? 'text' : 'password'}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="请再次输入新密码"
          autoComplete="new-password"
          error={errors.new_password_confirmation}
          disabled={submitting}
          rightAdornment={
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowConfirm((prev) => !prev)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-container hover:text-foreground"
              aria-label={showConfirm ? '隐藏确认密码' : '显示确认密码'}
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
      </form>
    </Modal>
  );
}

export default ChangePasswordModal;
