<?php

namespace App\Http\Requests\Admin\Specimen;

use Illuminate\Foundation\Http\FormRequest;

class StoreSpecimenRequest extends FormRequest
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
            'category_id' => ['required', 'integer', 'min:1', 'exists:specimen_categories,id'],
            'specimen_code' => ['required', 'string', 'max:40'],
            'name' => ['required', 'string', 'max:120'],
            'scientific_name' => ['nullable', 'string', 'max:200'],
            'aliases' => ['nullable', 'string', 'max:255'],
            'collection_location' => ['nullable', 'string', 'max:255'],
            'collection_date' => ['nullable', 'date_format:Y-m-d'],
            'collector' => ['nullable', 'string', 'max:100'],
            'specimen_source' => ['nullable', 'string', 'max:150'],
            'morphology' => ['nullable', 'string'],
            'science_value' => ['nullable', 'string'],
            'popular_intro' => ['nullable', 'string'],
            'preservation_method' => ['nullable', 'string', 'max:100'],
            'storage_location' => ['nullable', 'string', 'max:255'],
            'allow_borrow' => ['nullable', 'boolean'],
            'display_status' => ['nullable', 'string', 'in:draft,published,offline'],
            'initial_quantity' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
