<?php

namespace App\Http\Requests\Admin\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class RepairAnomalyRequest extends FormRequest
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
            'processing_note' => ['required', 'string', 'max:1000'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $note = $this->input('processing_note');
            if (is_string($note) && trim($note) === '') {
                $validator->errors()->add('processing_note', '处理说明不能为空');
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'processing_note.required' => '处理说明不能为空',
            'processing_note.string' => '处理说明必须为字符串',
            'processing_note.max' => '处理说明长度不能超过1000个字符',
        ];
    }
}
