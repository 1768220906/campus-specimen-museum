<?php

namespace App\Http\Requests\Admin\Borrowing;

use Illuminate\Foundation\Http\FormRequest;

class AcceptReturnRequest extends FormRequest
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
            'good_quantity' => ['required', 'integer', 'min:0'],
            'damaged_quantity' => ['required', 'integer', 'min:0'],
            'lost_quantity' => ['required', 'integer', 'min:0'],
            'returned_at' => ['required', 'date'],
            'anomaly_note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'good_quantity.required' => '完好归还数量不能为空',
            'good_quantity.integer' => '完好归还数量必须为整数',
            'good_quantity.min' => '完好归还数量不能小于0',
            'damaged_quantity.required' => '损坏归还数量不能为空',
            'damaged_quantity.integer' => '损坏归还数量必须为整数',
            'damaged_quantity.min' => '损坏归还数量不能小于0',
            'lost_quantity.required' => '丢失归还数量不能为空',
            'lost_quantity.integer' => '丢失归还数量必须为整数',
            'lost_quantity.min' => '丢失归还数量不能小于0',
            'returned_at.required' => '归还时间不能为空',
            'returned_at.date' => '归还时间格式不正确',
            'anomaly_note.max' => '异常说明不能超过1000个字符',
        ];
    }
}
