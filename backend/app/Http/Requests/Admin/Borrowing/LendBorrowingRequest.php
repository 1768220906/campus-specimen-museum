<?php

namespace App\Http\Requests\Admin\Borrowing;

use Illuminate\Foundation\Http\FormRequest;

class LendBorrowingRequest extends FormRequest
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
            'actual_quantity' => ['required', 'integer', 'min:1'],
            'lent_at' => ['required', 'date'],
            'remark' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'actual_quantity.required' => '实际借出数量不能为空',
            'actual_quantity.integer' => '实际借出数量必须为整数',
            'actual_quantity.min' => '实际借出数量必须大于0',
            'lent_at.required' => '借出时间不能为空',
            'lent_at.date' => '借出时间格式不正确',
            'remark.max' => '备注不能超过1000个字符',
        ];
    }
}
