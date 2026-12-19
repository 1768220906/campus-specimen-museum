<?php

namespace App\Http\Requests\Admin\Borrowing;

use Illuminate\Foundation\Http\FormRequest;

class CancelBorrowingRequest extends FormRequest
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
            'cancel_reason' => ['required', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'cancel_reason.required' => '取消原因不能为空',
            'cancel_reason.string' => '取消原因必须为字符串',
            'cancel_reason.max' => '取消原因不能超过1000个字符',
        ];
    }
}
