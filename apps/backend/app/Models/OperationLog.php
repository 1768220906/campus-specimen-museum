<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OperationLog extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'operation_logs';

    protected $fillable = [
        'admin_user_id',
        'actor_account',
        'actor_name',
        'actor_roles',
        'event_type',
        'module',
        'action',
        'target_type',
        'target_id',
        'summary',
        'detail',
        'user_agent',
        'ip_address',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'admin_user_id' => 'integer',
            'target_id' => 'integer',
            'detail' => 'array',
        ];
    }

    public function adminUser(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class);
    }
}
