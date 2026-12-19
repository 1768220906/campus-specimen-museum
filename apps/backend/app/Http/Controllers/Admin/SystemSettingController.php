<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\UpdateSystemSettingRequest;
use App\Models\AdminUser;
use App\Services\SystemSettingService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class SystemSettingController
{
    public function __construct(
        private readonly SystemSettingService $systemSettings,
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->systemSettings->getRow());
    }

    public function update(UpdateSystemSettingRequest $request): JsonResponse
    {
        $result = $this->systemSettings->update(
            $this->actor($request),
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    private function actor(Request $request): AdminUser
    {
        $user = $request->user();
        if ($user instanceof AdminUser) {
            return $user;
        }

        try {
            $user = $request->user('admin');
        } catch (Throwable) {
            $user = null;
        }

        if ($user instanceof AdminUser) {
            return $user;
        }

        throw ApiException::fromCode(ErrorCode::UNAUTHENTICATED);
    }
}
