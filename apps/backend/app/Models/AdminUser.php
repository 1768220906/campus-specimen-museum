<?php

namespace App\Models;

use App\Enums\PermissionCode;
use App\Enums\RoleCode;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class AdminUser extends Authenticatable
{
    use HasApiTokens;

    protected $table = 'admin_users';

    protected $fillable = [
        'username',
        'name',
        'password_hash',
        'phone',
        'status',
        'must_change_password',
        'last_login_at',
    ];

    protected $hidden = [
        'password_hash',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'must_change_password' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    public function getAuthPassword(): string
    {
        return $this->password_hash;
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'admin_user_roles', 'admin_user_id', 'role_id');
    }

    public function operationLogs(): HasMany
    {
        return $this->hasMany(OperationLog::class);
    }

    public function hasRole(string $code): bool
    {
        if ($this->relationLoaded('roles')) {
            return $this->roles->contains('code', $code);
        }

        return $this->roles()->where('code', $code)->exists();
    }

    public function isSuperAdmin(): bool
    {
        return $this->hasRole(RoleCode::SUPER_ADMIN->value);
    }

    /**
     * @return list<string>
     */
    public function getAllPermissionCodes(): array
    {
        if ($this->isSuperAdmin()) {
            return PermissionCode::values();
        }

        return $this->roles()
            ->with('permissions')
            ->get()
            ->flatMap(fn (Role $role) => $role->permissions->pluck('code'))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
}
