<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\UploadMediaRequest;
use App\Models\AdminUser;
use App\Services\MediaStorageService;
use App\Services\OperationLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Throwable;

class MediaController
{
    public function __construct(
        private readonly MediaStorageService $mediaStorage,
        private readonly OperationLogService $operationLogs,
    ) {}

    public function upload(UploadMediaRequest $request): JsonResponse
    {
        $actor = $this->actor($request);
        $validated = $request->validated();
        $file = $request->file('file');

        if (! $file instanceof UploadedFile) {
            throw ApiException::fromCode(ErrorCode::INVALID_FILE, '图片格式或大小不符合要求');
        }

        $result = $this->mediaStorage->uploadPublicImage(
            $file,
            allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        );

        $usage = (string) $validated['usage'];

        $this->operationLogs->recordBusinessOperation(
            admin: $actor,
            module: 'media',
            action: 'upload_image',
            summary: '上传业务图片',
            targetType: null,
            targetId: null,
            detail: [
                'usage' => $usage,
                'image_path' => $result['path'],
                'mime_type' => $result['mime_type'],
                'file_size_bytes' => $result['size'],
            ],
        );

        return ApiResponse::success([
            'usage' => $usage,
            'image_path' => $result['path'],
            'image_url' => $result['url'],
            'mime_type' => $result['mime_type'],
            'file_size_bytes' => $result['size'],
        ]);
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
