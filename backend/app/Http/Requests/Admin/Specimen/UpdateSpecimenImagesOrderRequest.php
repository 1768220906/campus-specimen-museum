<?php

namespace App\Http\Requests\Admin\Specimen;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateSpecimenImagesOrderRequest extends FormRequest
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
            'images' => ['required', 'array'],
            'images.*' => ['required', 'array'],
            'images.*.id' => ['required', 'integer', 'min:1', 'distinct'],
            'images.*.sort_order' => ['required', 'integer', 'min:0'],
            'images.*.is_cover' => ['required', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $images = $this->input('images');
            if (! is_array($images)) {
                return;
            }

            $coverCount = 0;
            foreach ($images as $image) {
                if (is_array($image) && filter_var($image['is_cover'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                    $coverCount++;
                }
            }

            if ($coverCount > 1) {
                $validator->errors()->add('images', '最多只能设置一张封面图片');
            }
        });
    }
}
