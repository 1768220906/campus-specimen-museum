<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use App\Models\Specimen;
use App\Models\SpecimenBorrowing;
use App\Models\SpecimenCategory;
use App\Models\SpecimenImage;
use App\Models\SpecimenInventoryLog;
use App\Support\HtmlSanitizer;
use DateTimeInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class SpecimenService
{
    private const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

    private const IMAGE_MAX_COUNT_PER_REQUEST = 10;

    /** @var array<string, string> */
    private const IMAGE_MIME_EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    /** @var list<string> */
    private const UNFINISHED_BORROWING_STATUSES = [
        'pending_review',
        'pending_lend',
        'lent',
        'overdue',
        'partially_returned',
    ];

    /** @var array<string, string> */
    private const STATUS_LABELS = [
        'draft' => '草稿',
        'published' => '已发布',
        'offline' => '已下架',
    ];

    /** @var list<string> */
    private const SPECIMEN_UPDATABLE_FIELDS = [
        'category_id',
        'name',
        'scientific_name',
        'aliases',
        'collection_location',
        'collection_date',
        'collector',
        'specimen_source',
        'morphology',
        'science_value',
        'popular_intro',
        'preservation_method',
        'storage_location',
        'allow_borrow',
    ];

    /** @var list<string> */
    private const SPECIMEN_HTML_FIELDS = [
        'morphology',
        'science_value',
        'popular_intro',
    ];

    public function __construct(
        private readonly OperationLogService $operationLogs,
    ) {}

    public function listCategories(array $filters): LengthAwarePaginator
    {
        $query = SpecimenCategory::query()
            ->withCount('specimens as specimen_count');

        $keyword = trim((string) ($filters['keyword'] ?? ''));
        if ($keyword !== '') {
            $query->where(function ($builder) use ($keyword): void {
                $builder->where('name', 'like', "%{$keyword}%")
                    ->orWhere('code', 'like', "%{$keyword}%");
            });
        }

        if (isset($filters['is_enabled']) && $filters['is_enabled'] !== '') {
            $query->where('is_enabled', (bool) (int) $filters['is_enabled']);
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(1, (int) ($filters['page_size'] ?? 20)));

        $paginator = $query
            ->orderBy('sort_order')
            ->orderBy('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (SpecimenCategory $category): array => $this->formatCategoryListItem($category),
        );

        return $paginator;
    }

    public function getCategory(int $id): array
    {
        $category = SpecimenCategory::query()
            ->withCount('specimens as specimen_count')
            ->find($id);

        if (! $category) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '分类不存在');
        }

        return $this->formatCategoryDetail($category);
    }

    public function createCategory(AdminUser $actor, array $data): array
    {
        return DB::transaction(function () use ($actor, $data): array {
            $code = trim((string) $data['code']);

            if (SpecimenCategory::query()->where('code', $code)->exists()) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '分类编码已存在');
            }

            $isEnabled = array_key_exists('is_enabled', $data) && $data['is_enabled'] !== null
                ? (bool) $data['is_enabled']
                : true;

            try {
                $category = SpecimenCategory::query()->create([
                    'name' => trim((string) $data['name']),
                    'code' => $code,
                    'image_path' => $this->nullableString($data['image_path'] ?? null),
                    'description' => $this->sanitizeNullableHtml($data['description'] ?? null),
                    'sort_order' => (int) ($data['sort_order'] ?? 0),
                    'is_enabled' => $isEnabled,
                ]);
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '分类编码已存在');
                }
                throw $exception;
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen_category',
                action: 'create',
                summary: '新增标本分类',
                targetType: 'specimen_category',
                targetId: (int) $category->id,
                detail: [
                    'category_id' => (int) $category->id,
                    'name' => $category->name,
                    'sort_order' => (int) $category->sort_order,
                    'is_enabled' => (bool) $category->is_enabled,
                ],
            );

            return $this->formatCategoryMutationResult($category);
        });
    }

    public function updateCategory(AdminUser $actor, int $id, array $data): array
    {
        return DB::transaction(function () use ($actor, $id, $data): array {
            $category = SpecimenCategory::query()->whereKey($id)->lockForUpdate()->first();
            if (! $category) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '分类不存在');
            }

            $changes = [];

            if (array_key_exists('code', $data)) {
                $newCode = trim((string) $data['code']);
                $duplicate = SpecimenCategory::query()
                    ->where('code', $newCode)
                    ->where('id', '!=', $id)
                    ->exists();
                if ($duplicate) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '分类编码已存在');
                }
            }

            $fields = ['name', 'code', 'image_path', 'description', 'sort_order', 'is_enabled'];
            foreach ($fields as $field) {
                if (! array_key_exists($field, $data)) {
                    continue;
                }

                $value = $data[$field];
                if ($field === 'name' || $field === 'code') {
                    $value = trim((string) $value);
                } elseif ($field === 'image_path') {
                    $value = $this->nullableString($value);
                } elseif ($field === 'description') {
                    $value = $this->sanitizeNullableHtml($value);
                } elseif ($field === 'sort_order') {
                    $value = (int) $value;
                } elseif ($field === 'is_enabled') {
                    $value = (bool) $value;
                }

                $oldComparable = $this->comparableValue($field, $category->getAttribute($field));
                $newComparable = $this->comparableValue($field, $value);
                if ($oldComparable !== $newComparable) {
                    $changes[$field] = ['from' => $oldComparable, 'to' => $newComparable];
                }

                $category->setAttribute($field, $value);
            }

            try {
                $category->save();
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '分类编码已存在');
                }
                throw $exception;
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen_category',
                action: 'update',
                summary: '修改标本分类',
                targetType: 'specimen_category',
                targetId: (int) $category->id,
                detail: [
                    'category_id' => (int) $category->id,
                    'changes' => $changes,
                ],
            );

            return $this->formatCategoryMutationResult($category);
        });
    }

    public function deleteCategory(AdminUser $actor, int $id): array
    {
        return DB::transaction(function () use ($actor, $id): array {
            $category = SpecimenCategory::query()->whereKey($id)->lockForUpdate()->first();
            if (! $category) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '分类不存在');
            }

            $hasReferences = Specimen::withTrashed()
                ->where('category_id', $id)
                ->exists();
            if ($hasReferences) {
                throw ApiException::fromCode(
                    ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                    '该分类下仍有关联标本，只能禁用',
                );
            }

            $detail = [
                'category_id' => (int) $category->id,
                'name' => $category->name,
            ];

            try {
                $category->delete();
            } catch (QueryException $exception) {
                if ($this->isForeignKeyViolation($exception)) {
                    throw ApiException::fromCode(
                        ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                        '该分类下仍有关联标本，只能禁用',
                    );
                }
                throw $exception;
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen_category',
                action: 'delete',
                summary: '删除标本分类',
                targetType: 'specimen_category',
                targetId: $id,
                detail: $detail,
            );

            return [
                'id' => $id,
                'deleted' => true,
            ];
        });
    }

    /**
     * @return array{paginator: LengthAwarePaginator, summary: array<string, int>}
     */
    public function listSpecimens(array $filters): array
    {
        $baseQuery = Specimen::query();

        $keyword = trim((string) ($filters['keyword'] ?? ''));
        if ($keyword !== '') {
            $baseQuery->where(function ($builder) use ($keyword): void {
                $builder->where('name', 'like', "%{$keyword}%")
                    ->orWhere('specimen_code', 'like', "%{$keyword}%")
                    ->orWhere('scientific_name', 'like', "%{$keyword}%");
            });
        }

        if (! empty($filters['category_id'])) {
            $baseQuery->where('category_id', (int) $filters['category_id']);
        }

        if (isset($filters['allow_borrow']) && $filters['allow_borrow'] !== '') {
            $baseQuery->where('allow_borrow', (bool) (int) $filters['allow_borrow']);
        }

        $summaryRow = (clone $baseQuery)
            ->selectRaw(
                "COUNT(*) AS total_count,
                 COALESCE(SUM(CASE WHEN display_status = 'published' THEN 1 ELSE 0 END), 0) AS published_count,
                 COALESCE(SUM(CASE WHEN display_status = 'draft' THEN 1 ELSE 0 END), 0) AS draft_count,
                 COALESCE(SUM(CASE WHEN display_status = 'offline' THEN 1 ELSE 0 END), 0) AS offline_count"
            )
            ->first();

        $summary = [
            'total' => (int) ($summaryRow->total_count ?? 0),
            'published' => (int) ($summaryRow->published_count ?? 0),
            'draft' => (int) ($summaryRow->draft_count ?? 0),
            'offline' => (int) ($summaryRow->offline_count ?? 0),
        ];

        if (! empty($filters['display_status'])) {
            $baseQuery->where('display_status', (string) $filters['display_status']);
        }

        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(1, (int) ($filters['page_size'] ?? 20)));

        $paginator = $baseQuery
            ->with([
                'images' => fn ($relation) => $relation
                    ->orderByDesc('is_cover')
                    ->orderBy('sort_order')
                    ->orderBy('id'),
            ])
            ->orderByDesc('id')
            ->paginate($pageSize, ['*'], 'page', $page);

        $paginator->getCollection()->transform(
            fn (Specimen $specimen): array => $this->formatSpecimenListItem($specimen),
        );

        return [
            'paginator' => $paginator,
            'summary' => $summary,
        ];
    }

    public function getSpecimen(int $id): array
    {
        $specimen = Specimen::query()
            ->with([
                'images' => fn ($relation) => $relation
                    ->orderBy('sort_order')
                    ->orderBy('id'),
            ])
            ->find($id);

        if (! $specimen) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
        }

        return $this->formatSpecimenDetail($specimen);
    }

    public function createSpecimen(AdminUser $actor, array $data): array
    {
        return DB::transaction(function () use ($actor, $data): array {
            $category = SpecimenCategory::query()
                ->whereKey((int) $data['category_id'])
                ->lockForUpdate()
                ->first();
            if (! $category) {
                throw $this->validationError('category_id', '分类不存在');
            }
            if (! $category->is_enabled) {
                throw ApiException::fromCode(
                    ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                    '分类已禁用，不允许新增标本',
                );
            }

            $code = trim((string) $data['specimen_code']);
            if (Specimen::withTrashed()->where('specimen_code', $code)->exists()) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '标本编号已存在');
            }

            $initialQuantity = max(0, (int) ($data['initial_quantity'] ?? 0));
            $displayStatus = (string) ($data['display_status'] ?? 'draft');

            try {
                $specimen = Specimen::query()->create([
                    'category_id' => (int) $category->id,
                    'specimen_code' => $code,
                    'name' => trim((string) $data['name']),
                    'scientific_name' => $this->nullableString($data['scientific_name'] ?? null),
                    'aliases' => $this->nullableString($data['aliases'] ?? null),
                    'collection_location' => $this->nullableString($data['collection_location'] ?? null),
                    'collection_date' => $data['collection_date'] ?? null,
                    'collector' => $this->nullableString($data['collector'] ?? null),
                    'specimen_source' => $this->nullableString($data['specimen_source'] ?? null),
                    'morphology' => $this->sanitizeNullableHtml($data['morphology'] ?? null),
                    'science_value' => $this->sanitizeNullableHtml($data['science_value'] ?? null),
                    'popular_intro' => $this->sanitizeNullableHtml($data['popular_intro'] ?? null),
                    'preservation_method' => $this->nullableString($data['preservation_method'] ?? null),
                    'storage_location' => $this->nullableString($data['storage_location'] ?? null),
                    'total_quantity' => $initialQuantity,
                    'available_quantity' => $initialQuantity,
                    'borrowed_quantity' => 0,
                    'abnormal_pending_quantity' => 0,
                    'allow_borrow' => (bool) ($data['allow_borrow'] ?? false),
                    'display_status' => $displayStatus,
                    'view_count' => 0,
                ]);
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '标本编号已存在');
                }
                throw $exception;
            }

            $operationNo = null;
            if ($initialQuantity > 0) {
                $operationNo = $this->generateInboundOperationNo();
                foreach (['total', 'available'] as $balanceType) {
                    SpecimenInventoryLog::query()->create([
                        'operation_no' => $operationNo,
                        'specimen_id' => (int) $specimen->id,
                        'balance_type' => $balanceType,
                        'change_type' => 'inbound',
                        'quantity_delta' => $initialQuantity,
                        'before_quantity' => 0,
                        'after_quantity' => $initialQuantity,
                        'reason' => '新增标本初始入库',
                        'operator_id' => (int) $actor->id,
                    ]);
                }
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen',
                action: 'create',
                summary: '新增标本',
                targetType: 'specimen',
                targetId: (int) $specimen->id,
                detail: [
                    'specimen_id' => (int) $specimen->id,
                    'name' => $specimen->name,
                    'category_id' => (int) $specimen->category_id,
                    'initial_quantity' => $initialQuantity,
                    'inventory_operation_no' => $operationNo,
                ],
            );

            return [
                'id' => (int) $specimen->id,
                'specimen_code' => $specimen->specimen_code,
                'name' => $specimen->name,
                'total_quantity' => (int) $specimen->total_quantity,
                'available_quantity' => (int) $specimen->available_quantity,
                'borrowed_quantity' => (int) $specimen->borrowed_quantity,
                'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
                'display_status' => $specimen->display_status,
                'inventory_operation_no' => $operationNo,
            ];
        });
    }

    public function updateSpecimen(AdminUser $actor, int $id, array $data): array
    {
        return DB::transaction(function () use ($actor, $id, $data): array {
            $specimen = Specimen::query()->whereKey($id)->lockForUpdate()->first();
            if (! $specimen) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
            }

            if (array_key_exists('category_id', $data)) {
                $category = SpecimenCategory::query()->find((int) $data['category_id']);
                if (! $category) {
                    throw $this->validationError('category_id', '分类不存在');
                }
                if (! $category->is_enabled) {
                    throw ApiException::fromCode(
                        ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                        '分类已禁用，不能将标本调整到该分类',
                    );
                }
            }

            $changes = [];

            foreach (self::SPECIMEN_UPDATABLE_FIELDS as $field) {
                if (! array_key_exists($field, $data)) {
                    continue;
                }

                $value = $data[$field];
                if ($field === 'category_id') {
                    $value = (int) $value;
                } elseif ($field === 'name') {
                    $value = trim((string) $value);
                } elseif ($field === 'allow_borrow') {
                    $value = (bool) $value;
                } elseif (in_array($field, self::SPECIMEN_HTML_FIELDS, true)) {
                    $value = $this->sanitizeNullableHtml($value);
                } else {
                    $value = $this->nullableString($value);
                }

                $oldComparable = $this->comparableValue($field, $specimen->getAttribute($field));
                $newComparable = $this->comparableValue($field, $value);
                if ($oldComparable !== $newComparable) {
                    $changes[$field] = ['from' => $oldComparable, 'to' => $newComparable];
                }

                $specimen->setAttribute($field, $value);
            }

            $specimen->save();

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen',
                action: 'update',
                summary: '修改标本档案',
                targetType: 'specimen',
                targetId: (int) $specimen->id,
                detail: [
                    'specimen_id' => (int) $specimen->id,
                    'changes' => $changes,
                ],
            );

            return [
                'id' => (int) $specimen->id,
                'name' => $specimen->name,
                'category_id' => (int) $specimen->category_id,
                'storage_location' => $specimen->storage_location,
                'updated' => true,
            ];
        });
    }

    public function updateSpecimenStatus(AdminUser $actor, int $id, string $displayStatus): array
    {
        return DB::transaction(function () use ($actor, $id, $displayStatus): array {
            $specimen = Specimen::query()->whereKey($id)->lockForUpdate()->first();
            if (! $specimen) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
            }

            if ($displayStatus === 'published') {
                $category = SpecimenCategory::query()->find((int) $specimen->category_id);
                if (! $category || ! $category->is_enabled) {
                    throw ApiException::fromCode(
                        ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                        '分类禁用时不允许发布标本',
                    );
                }

                if (trim((string) $specimen->name) === '' || trim((string) $specimen->specimen_code) === '') {
                    throw $this->validationError('specimen', '标本必要信息不完整，不能发布');
                }
            }

            $previousStatus = (string) $specimen->display_status;
            $specimen->display_status = $displayStatus;
            $specimen->save();

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen',
                action: 'update_status',
                summary: '修改标本展示状态',
                targetType: 'specimen',
                targetId: (int) $specimen->id,
                detail: [
                    'specimen_id' => (int) $specimen->id,
                    'from' => $previousStatus,
                    'to' => $displayStatus,
                ],
            );

            return [
                'id' => (int) $specimen->id,
                'display_status' => $specimen->display_status,
                'display_status_label' => self::STATUS_LABELS[$displayStatus] ?? $displayStatus,
            ];
        });
    }

    public function deleteSpecimen(AdminUser $actor, int $id): array
    {
        $existing = Specimen::withTrashed()->find($id);
        if (! $existing) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
        }

        if ($existing->trashed()) {
            return [
                'id' => (int) $existing->id,
                'deleted' => true,
                'history_preserved' => true,
            ];
        }

        return DB::transaction(function () use ($actor, $id): array {
            $specimen = Specimen::withTrashed()->whereKey($id)->lockForUpdate()->first();
            if (! $specimen) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
            }

            if ($specimen->trashed()) {
                return [
                    'id' => (int) $specimen->id,
                    'deleted' => true,
                    'history_preserved' => true,
                ];
            }

            $hasUnfinishedBorrowing = SpecimenBorrowing::query()
                ->where('specimen_id', $id)
                ->whereIn('status', self::UNFINISHED_BORROWING_STATUSES)
                ->exists();
            if ($hasUnfinishedBorrowing) {
                throw ApiException::fromCode(
                    ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                    '标本存在未完结借用，暂不能作废',
                );
            }

            $specimen->delete();

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen',
                action: 'delete',
                summary: '删除（作废）标本',
                targetType: 'specimen',
                targetId: $id,
                detail: [
                    'specimen_id' => $id,
                    'name' => $specimen->name,
                    'history_preserved' => true,
                ],
            );

            return [
                'id' => $id,
                'deleted' => true,
                'history_preserved' => true,
            ];
        });
    }

    /**
     * @param  array<int, mixed>  $files
     * @return array<string, mixed>
     */
    public function uploadImages(AdminUser $actor, int $specimenId, array $files): array
    {
        $files = array_values($files);
        if ($files === [] || count($files) > self::IMAGE_MAX_COUNT_PER_REQUEST) {
            throw $this->invalidImageFile();
        }

        $prepared = [];
        foreach ($files as $file) {
            if (! $file instanceof UploadedFile || ! $file->isValid()) {
                throw $this->invalidImageFile();
            }

            $size = (int) $file->getSize();
            if ($size <= 0 || $size > self::IMAGE_MAX_BYTES) {
                throw $this->invalidImageFile();
            }

            $mime = (string) $file->getMimeType();
            if (! array_key_exists($mime, self::IMAGE_MIME_EXTENSIONS)) {
                throw $this->invalidImageFile();
            }

            $originalName = trim((string) $file->getClientOriginalName());
            if ($originalName === '') {
                $originalName = 'image.'.self::IMAGE_MIME_EXTENSIONS[$mime];
            }

            $prepared[] = [
                'file' => $file,
                'mime' => $mime,
                'size' => $size,
                'original_name' => mb_substr($originalName, 0, 255),
            ];
        }

        $storedPaths = [];

        try {
            $createdImages = DB::transaction(function () use ($actor, $specimenId, $prepared, &$storedPaths): array {
                $specimen = Specimen::query()->whereKey($specimenId)->lockForUpdate()->first();
                if (! $specimen) {
                    throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
                }

                $existingCount = SpecimenImage::query()->where('specimen_id', $specimenId)->count();
                $maxSortOrder = SpecimenImage::query()->where('specimen_id', $specimenId)->max('sort_order');
                $nextSortOrder = $existingCount === 0 ? 1 : ((int) $maxSortOrder + 1);

                $created = [];
                foreach ($prepared as $index => $item) {
                    /** @var UploadedFile $uploaded */
                    $uploaded = $item['file'];
                    $extension = self::IMAGE_MIME_EXTENSIONS[$item['mime']];
                    $filename = Str::random(40).'.'.$extension;
                    $directory = "specimens/{$specimenId}/images";

                    $path = Storage::disk((string) config('museum.public_disk', 'public'))->putFileAs($directory, $uploaded, $filename);
                    if (! is_string($path) || $path === '') {
                        throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR, '图片保存失败');
                    }
                    $storedPaths[] = $path;

                    $isCover = $existingCount === 0 && $index === 0;
                    if ($isCover) {
                        SpecimenImage::query()
                            ->where('specimen_id', $specimenId)
                            ->where('is_cover', true)
                            ->update(['is_cover' => false]);
                    }

                    $image = SpecimenImage::query()->create([
                        'specimen_id' => $specimenId,
                        'image_path' => $path,
                        'original_name' => $item['original_name'],
                        'mime_type' => $item['mime'],
                        'file_size_bytes' => $item['size'],
                        'sort_order' => $nextSortOrder++,
                        'is_cover' => $isCover,
                    ]);

                    $created[] = $image;
                }

                $this->operationLogs->recordBusinessOperation(
                    admin: $actor,
                    module: 'specimen',
                    action: 'upload_images',
                    summary: '上传标本图片',
                    targetType: 'specimen',
                    targetId: $specimenId,
                    detail: [
                        'specimen_id' => $specimenId,
                        'image_ids' => array_map(fn (SpecimenImage $image): int => (int) $image->id, $created),
                        'count' => count($created),
                    ],
                );

                return $created;
            });
        } catch (Throwable $exception) {
            foreach ($storedPaths as $path) {
                Storage::disk((string) config('museum.public_disk', 'public'))->delete($path);
            }
            throw $exception;
        }

        return [
            'specimen_id' => $specimenId,
            'images' => array_map(fn (SpecimenImage $image): array => $this->formatImage($image), $createdImages),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<string, mixed>
     */
    public function updateImagesOrder(AdminUser $actor, int $specimenId, array $items): array
    {
        return DB::transaction(function () use ($actor, $specimenId, $items): array {
            $specimen = Specimen::query()->whereKey($specimenId)->lockForUpdate()->first();
            if (! $specimen) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
            }

            $currentImages = SpecimenImage::query()
                ->where('specimen_id', $specimenId)
                ->lockForUpdate()
                ->orderBy('id')
                ->get();

            $currentIds = $currentImages->pluck('id')->map(fn ($value): int => (int) $value)->all();
            sort($currentIds);

            $submitted = [];
            foreach ($items as $item) {
                $imageId = (int) ($item['id'] ?? 0);
                if ($imageId <= 0 || array_key_exists($imageId, $submitted)) {
                    throw ApiException::fromCode(
                        ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                        '图片集合已变化，请刷新后重试',
                    );
                }

                $submitted[$imageId] = [
                    'sort_order' => (int) ($item['sort_order'] ?? 0),
                    'is_cover' => filter_var($item['is_cover'] ?? false, FILTER_VALIDATE_BOOLEAN),
                ];
            }

            $submittedIds = array_map('intval', array_keys($submitted));
            sort($submittedIds);
            if ($submittedIds !== $currentIds) {
                throw ApiException::fromCode(
                    ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                    '图片集合已变化，请刷新后重试',
                );
            }

            $coverCount = count(array_filter($submitted, fn (array $item): bool => $item['is_cover']));
            if ($coverCount > 1) {
                throw $this->validationError('images', '最多只能设置一张封面图片');
            }

            SpecimenImage::query()
                ->where('specimen_id', $specimenId)
                ->update(['is_cover' => false]);

            $imagesById = $currentImages->keyBy('id');
            $coverImageId = null;

            foreach ($submitted as $imageId => $payload) {
                /** @var SpecimenImage|null $image */
                $image = $imagesById->get($imageId);
                if (! $image) {
                    throw ApiException::fromCode(
                        ErrorCode::CONFLICT_STATE_OR_UNIQUE,
                        '图片集合已变化，请刷新后重试',
                    );
                }

                $image->sort_order = $payload['sort_order'];
                $image->is_cover = $payload['is_cover'];
                $image->save();

                if ($payload['is_cover']) {
                    $coverImageId = (int) $image->id;
                }
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen',
                action: 'update_images_order',
                summary: '调整标本图片排序与封面',
                targetType: 'specimen',
                targetId: $specimenId,
                detail: [
                    'specimen_id' => $specimenId,
                    'updated_count' => count($submitted),
                    'cover_image_id' => $coverImageId,
                ],
            );

            return [
                'specimen_id' => $specimenId,
                'updated_count' => count($submitted),
                'cover_image_id' => $coverImageId,
            ];
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function deleteImage(AdminUser $actor, int $specimenId, int $imageId): array
    {
        $result = DB::transaction(function () use ($actor, $specimenId, $imageId): array {
            $specimen = Specimen::query()->whereKey($specimenId)->lockForUpdate()->first();
            if (! $specimen) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '标本不存在');
            }

            $image = SpecimenImage::query()->whereKey($imageId)->lockForUpdate()->first();
            if ($image && (int) $image->specimen_id !== $specimenId) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '图片不存在或不属于该标本');
            }

            if (! $image) {
                return [
                    'response' => [
                        'specimen_id' => $specimenId,
                        'image_id' => $imageId,
                        'deleted' => true,
                    ],
                    'path' => null,
                ];
            }

            $path = $image->image_path;
            $image->delete();

            $this->operationLogs->recordBusinessOperation(
                admin: $actor,
                module: 'specimen',
                action: 'delete_image',
                summary: '删除标本图片',
                targetType: 'specimen',
                targetId: $specimenId,
                detail: [
                    'specimen_id' => $specimenId,
                    'image_id' => $imageId,
                ],
            );

            return [
                'response' => [
                    'specimen_id' => $specimenId,
                    'image_id' => $imageId,
                    'deleted' => true,
                ],
                'path' => $path,
            ];
        });

        if (is_string($result['path']) && $result['path'] !== '') {
            Storage::disk((string) config('museum.public_disk', 'public'))->delete($result['path']);
        }

        return $result['response'];
    }

    private function formatCategoryListItem(SpecimenCategory $category): array
    {
        return [
            'id' => (int) $category->id,
            'name' => $category->name,
            'code' => $category->code,
            'image_url' => $this->fileUrl($category->image_path),
            'description' => $category->description,
            'sort_order' => (int) $category->sort_order,
            'is_enabled' => (bool) $category->is_enabled,
            'specimen_count' => (int) ($category->specimen_count ?? 0),
        ];
    }

    private function formatCategoryDetail(SpecimenCategory $category): array
    {
        return [
            'id' => (int) $category->id,
            'name' => $category->name,
            'code' => $category->code,
            'image_path' => $category->image_path,
            'description' => $category->description,
            'sort_order' => (int) $category->sort_order,
            'is_enabled' => (bool) $category->is_enabled,
            'specimen_count' => (int) ($category->specimen_count ?? 0),
        ];
    }

    private function formatCategoryMutationResult(SpecimenCategory $category): array
    {
        return [
            'id' => (int) $category->id,
            'name' => $category->name,
            'code' => $category->code,
            'sort_order' => (int) $category->sort_order,
            'is_enabled' => (bool) $category->is_enabled,
        ];
    }

    private function formatSpecimenListItem(Specimen $specimen): array
    {
        $cover = $specimen->images->firstWhere('is_cover', true) ?? $specimen->images->first();

        return [
            'id' => (int) $specimen->id,
            'specimen_code' => $specimen->specimen_code,
            'name' => $specimen->name,
            'scientific_name' => $specimen->scientific_name,
            'category_id' => (int) $specimen->category_id,
            'storage_location' => $specimen->storage_location,
            'total_quantity' => (int) $specimen->total_quantity,
            'available_quantity' => (int) $specimen->available_quantity,
            'display_status' => $specimen->display_status,
            'cover_url' => $this->fileUrl($cover?->image_path),
        ];
    }

    private function formatSpecimenDetail(Specimen $specimen): array
    {
        return [
            'id' => (int) $specimen->id,
            'specimen_code' => $specimen->specimen_code,
            'category_id' => (int) $specimen->category_id,
            'name' => $specimen->name,
            'scientific_name' => $specimen->scientific_name,
            'aliases' => $specimen->aliases,
            'collection_location' => $specimen->collection_location,
            'collection_date' => $specimen->collection_date?->format('Y-m-d'),
            'collector' => $specimen->collector,
            'specimen_source' => $specimen->specimen_source,
            'morphology' => $specimen->morphology,
            'science_value' => $specimen->science_value,
            'popular_intro' => $specimen->popular_intro,
            'preservation_method' => $specimen->preservation_method,
            'storage_location' => $specimen->storage_location,
            'total_quantity' => (int) $specimen->total_quantity,
            'available_quantity' => (int) $specimen->available_quantity,
            'borrowed_quantity' => (int) $specimen->borrowed_quantity,
            'abnormal_pending_quantity' => (int) $specimen->abnormal_pending_quantity,
            'allow_borrow' => (bool) $specimen->allow_borrow,
            'display_status' => $specimen->display_status,
            'images' => $specimen->images
                ->map(fn (SpecimenImage $image): array => $this->formatImage($image))
                ->values()
                ->all(),
        ];
    }

    private function formatImage(SpecimenImage $image): array
    {
        return [
            'id' => (int) $image->id,
            'image_url' => $this->fileUrl($image->image_path),
            'sort_order' => (int) $image->sort_order,
            'is_cover' => (bool) $image->is_cover,
        ];
    }

    private function fileUrl(?string $path): ?string
    {
        if ($path === null || trim($path) === '') {
            return null;
        }

        return Storage::disk((string) config('museum.public_disk', 'public'))->url($path);
    }

    private function nullableString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    private function sanitizeNullableHtml(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $sanitized = HtmlSanitizer::sanitize((string) $value);

        return $sanitized === '' ? null : $sanitized;
    }

    private function comparableValue(string $field, mixed $value): mixed
    {
        if ($value === null) {
            return null;
        }

        if ($value instanceof DateTimeInterface) {
            return $value->format('Y-m-d');
        }

        if ($field === 'category_id' || $field === 'sort_order') {
            return (int) $value;
        }

        if ($field === 'allow_borrow' || $field === 'is_enabled') {
            return (bool) $value;
        }

        return (string) $value;
    }

    private function generateInboundOperationNo(): string
    {
        do {
            $operationNo = 'OP-INBOUND-'.now()->format('Ymd').'-'.Str::upper(Str::random(6));
        } while (SpecimenInventoryLog::query()->where('operation_no', $operationNo)->exists());

        return $operationNo;
    }

    private function invalidImageFile(): ApiException
    {
        return ApiException::fromCode(ErrorCode::INVALID_FILE, '图片格式或大小不合规');
    }

    private function validationError(string $field, string $message): ApiException
    {
        return ApiException::fromCode(
            ErrorCode::VALIDATION_FAILED,
            ErrorCode::VALIDATION_FAILED->defaultMessage(),
            ['errors' => [$field => [$message]]],
        );
    }

    private function isUniqueViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? (string) $exception->getCode();

        return in_array($sqlState, ['23505', '23000'], true);
    }

    private function isForeignKeyViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? (string) $exception->getCode();

        return in_array($sqlState, ['23503', '23000'], true);
    }
}
