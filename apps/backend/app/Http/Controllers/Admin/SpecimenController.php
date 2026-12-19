<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\Specimen\StoreSpecimenRequest;
use App\Http\Requests\Admin\Specimen\UpdateSpecimenImagesOrderRequest;
use App\Http\Requests\Admin\Specimen\UpdateSpecimenRequest;
use App\Http\Requests\Admin\Specimen\UpdateSpecimenStatusRequest;
use App\Http\Requests\Admin\Specimen\UploadSpecimenImagesRequest;
use App\Models\AdminUser;
use App\Services\SpecimenService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class SpecimenController
{
    public function __construct(
        private readonly SpecimenService $specimens,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['nullable', 'string', 'max:100'],
            'category_id' => ['nullable', 'integer', 'min:1'],
            'display_status' => ['nullable', 'string', 'in:draft,published,offline'],
            'allow_borrow' => ['nullable', 'in:0,1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $result = $this->specimens->listSpecimens($validated);

        return ApiResponse::paginated(
            $result['paginator'],
            null,
            '获取成功',
            ['summary' => $result['summary']],
        );
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return ApiResponse::success($this->specimens->getSpecimen((int) $id));
    }

    public function store(StoreSpecimenRequest $request): JsonResponse
    {
        $result = $this->specimens->createSpecimen(
            $this->actor($request),
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    public function update(UpdateSpecimenRequest $request, string $id): JsonResponse
    {
        $result = $this->specimens->updateSpecimen(
            $this->actor($request),
            (int) $id,
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    public function updateStatus(UpdateSpecimenStatusRequest $request, string $id): JsonResponse
    {
        $result = $this->specimens->updateSpecimenStatus(
            $this->actor($request),
            (int) $id,
            (string) $request->validated('display_status'),
        );

        return ApiResponse::success($result);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $result = $this->specimens->deleteSpecimen(
            $this->actor($request),
            (int) $id,
        );

        return ApiResponse::success($result);
    }

    public function uploadImages(UploadSpecimenImagesRequest $request, string $id): JsonResponse
    {
        $files = $request->file('images', []);
        if (! is_array($files)) {
            $files = $files === null ? [] : [$files];
        }

        $result = $this->specimens->uploadImages(
            $this->actor($request),
            (int) $id,
            $files,
        );

        return ApiResponse::success($result);
    }

    public function updateImagesOrder(UpdateSpecimenImagesOrderRequest $request, string $id): JsonResponse
    {
        $items = $request->validated('images');

        $result = $this->specimens->updateImagesOrder(
            $this->actor($request),
            (int) $id,
            is_array($items) ? array_values($items) : [],
        );

        return ApiResponse::success($result);
    }

    public function destroyImage(Request $request, string $id, string $imageId): JsonResponse
    {
        $result = $this->specimens->deleteImage(
            $this->actor($request),
            (int) $id,
            (int) $imageId,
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
