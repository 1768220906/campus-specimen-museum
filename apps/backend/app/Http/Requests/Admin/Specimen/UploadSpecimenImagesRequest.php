<?php

namespace App\Http\Requests\Admin\Specimen;

use Illuminate\Foundation\Http\FormRequest;

class UploadSpecimenImagesRequest extends FormRequest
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
            'images' => ['required', 'array', 'min:1', 'max:10'],
            'images.*' => ['required', 'file'],
        ];
    }
}
