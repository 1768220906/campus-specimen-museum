<?php

namespace App\Http\Requests\Admin\Specimen;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateSpecimenRequest extends FormRequest
{
    private const INVENTORY_FIELDS = [
        'total_quantity',
        'available_quantity',
        'borrowed_quantity',
        'abnormal_pending_quantity',
    ];

    private const ALLOWED_FIELDS = [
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

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'category_id' => ['sometimes', 'required', 'integer', 'min:1', 'exists:specimen_categories,id'],
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'scientific_name' => ['sometimes', 'nullable', 'string', 'max:200'],
            'aliases' => ['sometimes', 'nullable', 'string', 'max:255'],
            'collection_location' => ['sometimes', 'nullable', 'string', 'max:255'],
            'collection_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'collector' => ['sometimes', 'nullable', 'string', 'max:100'],
            'specimen_source' => ['sometimes', 'nullable', 'string', 'max:150'],
            'morphology' => ['sometimes', 'nullable', 'string'],
            'science_value' => ['sometimes', 'nullable', 'string'],
            'popular_intro' => ['sometimes', 'nullable', 'string'],
            'preservation_method' => ['sometimes', 'nullable', 'string', 'max:100'],
            'storage_location' => ['sometimes', 'nullable', 'string', 'max:255'],
            'allow_borrow' => ['sometimes', 'required', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            foreach (self::INVENTORY_FIELDS as $field) {
                if ($this->exists($field)) {
                    $validator->errors()->add($field, '库存字段请使用库存接口调整');
                }
            }

            if ($this->exists('display_status')) {
                $validator->errors()->add('display_status', '展示状态请使用状态接口调整');
            }

            if ($this->exists('specimen_code')) {
                $validator->errors()->add('specimen_code', '标本编号不可修改');
            }

            $hasAny = false;
            foreach (self::ALLOWED_FIELDS as $field) {
                if ($this->exists($field)) {
                    $hasAny = true;
                    break;
                }
            }

            if (! $hasAny) {
                $hasProhibited = false;
                $prohibitedFields = array_merge(self::INVENTORY_FIELDS, ['display_status', 'specimen_code']);
                foreach ($prohibitedFields as $field) {
                    if ($this->exists($field)) {
                        $hasProhibited = true;
                        break;
                    }
                }

                if (! $hasProhibited) {
                    $validator->errors()->add('payload', '至少需要提交一个可修改字段');
                }
            }
        });
    }
}
