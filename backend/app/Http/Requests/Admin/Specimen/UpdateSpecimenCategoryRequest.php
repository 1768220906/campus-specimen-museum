<?php

namespace App\Http\Requests\Admin\Specimen;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateSpecimenCategoryRequest extends FormRequest
{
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
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'code' => ['sometimes', 'required', 'string', 'max:32'],
            'image_path' => ['sometimes', 'nullable', 'string', 'max:500'],
            'description' => ['sometimes', 'nullable', 'string'],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0'],
            'is_enabled' => ['sometimes', 'required', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $fields = ['name', 'code', 'image_path', 'description', 'sort_order', 'is_enabled'];
            $hasAny = false;
            foreach ($fields as $field) {
                if ($this->exists($field)) {
                    $hasAny = true;
                    break;
                }
            }

            if (! $hasAny) {
                $validator->errors()->add('payload', '至少需要提交一个可修改字段');
            }
        });
    }
}
