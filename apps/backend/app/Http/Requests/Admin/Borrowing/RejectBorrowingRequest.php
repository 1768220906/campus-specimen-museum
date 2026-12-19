<?php

namespace App\Http\Requests\Admin\Borrowing;

use Illuminate\Foundation\Http\FormRequest;

class RejectBorrowingRequest extends FormRequest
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
            'review_note' => ['required', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'review_note.required' => '拒绝原因必填',
            'review_note.string' => '拒绝原因必须为字符串',
            'review_note.max' => '拒绝原因不能超过1000个字符',
        ];
    }
}
