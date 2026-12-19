<?php

namespace App\Http\Requests\User\Borrowing;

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
            'cancel_reason' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'cancel_reason.string' => '撤回原因必须为字符串',
            'cancel_reason.max' => '撤回原因不能超过500个字符',
        ];
    }
}
