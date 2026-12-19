<?php

namespace App\Http\Requests\Admin\Specimen;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSpecimenStatusRequest extends FormRequest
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
            'display_status' => ['required', 'string', 'in:draft,published,offline'],
        ];
    }
}
