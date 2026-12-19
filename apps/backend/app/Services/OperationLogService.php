<?php

namespace App\Services;

use App\Models\AdminUser;
use App\Models\OperationLog;
use Illuminate\Http\Request;

class OperationLogService
{
    /** @var list<string> */
    private const SENSITIVE_KEYS = [
        'password',
        'password_hash',
        'password_confirmation',
        'old_password',
        'new_password',
        'initial_password',
        'token',
        'authorization',
        'secret',
        'session_key',
        'code',
        'sms_code',
    ];

    public function recordBusinessOperation(
        AdminUser $admin,
        string $module,
        string $action,
        string $summary,
        ?string $targetType = null,
        ?int $targetId = null,
        ?array $detail = null,
        ?Request $request = null,
    ): OperationLog {
        return $this->append(
            admin: $admin,
            actorAccount: $admin->username,
            eventType: 'business_operation',
            module: $module,
            action: $action,
            summary: $summary,
            targetType: $targetType,
            targetId: $targetId,
            detail: $detail,
            request: $request,
        );
    }

    public function recordLoginSuccess(AdminUser $admin, ?Request $request = null): OperationLog
    {
        return $this->append(
            admin: $admin,
            actorAccount: $admin->username,
            eventType: 'login_success',
            module: 'auth',
            action: 'login',
            summary: '管理员登录成功',
            targetType: 'admin_user',
            targetId: (int) $admin->id,
            detail: null,
            request: $request,
        );
    }

    public function recordLoginFailed(string $attemptedUsername, ?AdminUser $admin = null, ?Request $request = null): OperationLog
    {
        $account = trim($attemptedUsername) !== '' ? mb_substr(trim($attemptedUsername), 0, 64) : 'unknown';

        return $this->append(
            admin: $admin,
            actorAccount: $account,
            eventType: 'login_failed',
            module: 'auth',
            action: 'login',
            summary: '管理员登录失败',
            targetType: $admin ? 'admin_user' : null,
            targetId: $admin ? (int) $admin->id : null,
            detail: null,
            request: $request,
        );
    }

    public function recordLogout(AdminUser $admin, ?Request $request = null): OperationLog
    {
        return $this->append(
            admin: $admin,
            actorAccount: $admin->username,
            eventType: 'logout',
            module: 'auth',
            action: 'logout',
            summary: '管理员退出登录',
            targetType: 'admin_user',
            targetId: (int) $admin->id,
            detail: null,
            request: $request,
        );
    }

    private function append(
        ?AdminUser $admin,
        string $actorAccount,
        string $eventType,
        string $module,
        string $action,
        string $summary,
        ?string $targetType,
        ?int $targetId,
        ?array $detail,
        ?Request $request,
    ): OperationLog {
        $req = $request ?? request();

        $actorRoles = null;
        if ($admin !== null) {
            $codes = $admin->roles()->pluck('code')->sort()->values()->all();
            $actorRoles = $codes !== [] ? mb_substr(implode(',', $codes), 0, 255) : null;
        }

        $ip = $req?->ip();
        if (! is_string($ip) || filter_var($ip, FILTER_VALIDATE_IP) === false) {
            $ip = null;
        }

        $ua = $req?->userAgent();
        $ua = is_string($ua) && trim($ua) !== '' ? mb_substr($ua, 0, 500) : null;

        return OperationLog::query()->create([
            'admin_user_id' => $admin?->id,
            'actor_account' => $actorAccount,
            'actor_name' => $admin?->name,
            'actor_roles' => $actorRoles,
            'event_type' => $eventType,
            'module' => $module,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'summary' => mb_substr($summary, 0, 255),
            'detail' => $detail !== null ? $this->sanitizeDetail($detail) : null,
            'ip_address' => $ip,
            'user_agent' => $ua,
            'created_at' => now(),
        ]);
    }

    private function sanitizeDetail(array $data): array
    {
        $clean = [];
        foreach ($data as $key => $value) {
            $lowerKey = strtolower((string) $key);
            $isSensitive = false;
            foreach (self::SENSITIVE_KEYS as $sensitive) {
                if (str_contains($lowerKey, $sensitive)) {
                    $isSensitive = true;
                    break;
                }
            }
            if ($isSensitive) {
                continue;
            }

            $clean[$key] = is_array($value) ? $this->sanitizeDetail($value) : $value;
        }

        return $clean;
    }
}
