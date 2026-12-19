<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Requests\Admin\Specimen\StoreSpecimenCategoryRequest;
use App\Http\Requests\Admin\Specimen\UpdateSpecimenCategoryRequest;
use App\Models\AdminUser;
use App\Services\SpecimenService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class SpecimenCategoryController
{
    public function __construct(
        private readonly SpecimenService $specimens,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'keyword' => ['nullable', 'string', 'max:100'],
            'is_enabled' => ['nullable', 'in:0,1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $paginator = $this->specimens->listCategories($validated);

        return ApiResponse::paginated($paginator);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return ApiResponse::success($this->specimens->getCategory((int) $id));
    }

    public function store(StoreSpecimenCategoryRequest $request): JsonResponse
    {
        $result = $this->specimens->createCategory(
            $this->actor($request),
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    public function update(UpdateSpecimenCategoryRequest $request, string $id): JsonResponse
    {
        $result = $this->specimens->updateCategory(
            $this->actor($request),
            (int) $id,
            $request->validated(),
        );

        return ApiResponse::success($result);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $result = $this->specimens->deleteCategory(
            $this->actor($request),
            (int) $id,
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
