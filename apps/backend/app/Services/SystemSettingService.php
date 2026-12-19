<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use App\Models\SystemSetting;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class SystemSettingService
{
    /** @var list<string> */
    private const UPDATABLE_FIELDS = [
        'museum_name',
        'museum_intro',
        'opening_hours',
        'closed_day_note',
        'address',
        'contact_phone',
        'advance_booking_days',
        'max_reservation_people',
    ];

    public function __construct(
        private readonly OperationLogService $operationLogs,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function getRow(bool $lockForUpdate = false): array
    {
        $row = $this->fetchRowOrFail($lockForUpdate);

        return $this->formatRow($row);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{id: int, advance_booking_days: int, max_reservation_people: int, updated: bool}
     */
    public function update(AdminUser $admin, array $data): array
    {
        return DB::transaction(function () use ($admin, $data): array {
            $row = $this->fetchRowOrFail(true);

            $changes = [];
            foreach (self::UPDATABLE_FIELDS as $field) {
                if (! array_key_exists($field, $data)) {
                    continue;
                }

                $newValue = $data[$field];
                $oldValue = $row->{$field};

                if ($field === 'advance_booking_days' || $field === 'max_reservation_people') {
                    $newValue = (int) $newValue;
                    $oldValue = (int) $oldValue;
                }

                if ((string) ($oldValue ?? '') !== (string) ($newValue ?? '') || ($oldValue === null) !== ($newValue === null)) {
                    $changes[$field] = ['from' => $oldValue, 'to' => $newValue];
                }

                $row->{$field} = $newValue;
            }

            $row->save();

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'system_setting',
                action: 'update',
                summary: '修改系统设置',
                targetType: 'system_setting',
                targetId: 1,
                detail: [
                    'changes' => $changes,
                ],
            );

            return [
                'id' => 1,
                'advance_booking_days' => (int) $row->advance_booking_days,
                'max_reservation_people' => (int) $row->max_reservation_people,
                'updated' => true,
            ];
        });
    }

    private function fetchRowOrFail(bool $lockForUpdate): SystemSetting
    {
        try {
            $query = SystemSetting::query();
            if ($lockForUpdate) {
                $query->lockForUpdate();
            }
            $row = $query->find(1);
        } catch (Throwable $exception) {
            Log::error('System settings row unreadable', [
                'exception' => $exception::class,
                'message' => $exception->getMessage(),
            ]);

            throw ApiException::fromCode(ErrorCode::SYSTEM_SETTING_UNAVAILABLE);
        }

        if (! $row instanceof SystemSetting) {
            throw ApiException::fromCode(ErrorCode::SYSTEM_SETTING_UNAVAILABLE);
        }

        return $row;
    }

    /**
     * @return array<string, mixed>
     */
    private function formatRow(SystemSetting $row): array
    {
        return [
            'id' => (int) $row->id,
            'museum_name' => $row->museum_name,
            'museum_intro' => $row->museum_intro,
            'opening_hours' => $row->opening_hours,
            'closed_day_note' => $row->closed_day_note,
            'address' => $row->address,
            'contact_phone' => $row->contact_phone,
            'advance_booking_days' => (int) $row->advance_booking_days,
            'max_reservation_people' => (int) $row->max_reservation_people,
            'reminder_advance_hours' => (int) config('reminder.advance_hours'),
        ];
    }
}
