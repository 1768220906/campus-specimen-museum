<?php

namespace App\Http\Controllers;

use App\Enums\ErrorCode;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

class InternalReminderController
{
    public function run(Request $request): JsonResponse
    {
        $expected = trim((string) config('reminder.cron_secret', ''));
        $provided = trim((string) $request->header('X-Cron-Secret', ''));

        if ($expected === '' || $provided === '' || ! hash_equals($expected, $provided)) {
            return ApiResponse::error(ErrorCode::FORBIDDEN, '无效的定时任务凭证');
        }

        $lock = Cache::lock('museum:send-reminders:cron', 300);
        if (! $lock->get()) {
            return ApiResponse::success([
                'executed' => false,
                'skipped' => 'already_running',
            ], '已有提醒任务正在执行');
        }

        try {
            $exitCode = Artisan::call('museum:send-reminders');
            $output = trim(Artisan::output());

            Log::info('Reminder cron endpoint executed', [
                'exit_code' => $exitCode,
                'output' => $output,
            ]);

            if ($exitCode !== 0) {
                return ApiResponse::error(ErrorCode::INTERNAL_ERROR, '提醒任务执行失败');
            }

            return ApiResponse::success([
                'executed' => true,
                'exit_code' => $exitCode,
                'output' => $output,
            ], '提醒任务执行完成');
        } catch (Throwable $exception) {
            Log::error('Reminder cron endpoint failed', [
                'exception' => $exception::class,
                'message' => $exception->getMessage(),
            ]);

            return ApiResponse::error(ErrorCode::INTERNAL_ERROR, '提醒任务执行异常');
        } finally {
            $lock->release();
        }
    }
}
