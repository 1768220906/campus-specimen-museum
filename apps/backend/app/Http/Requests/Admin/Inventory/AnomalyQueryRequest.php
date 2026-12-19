<?php

namespace App\Http\Requests\Admin\Inventory;

use Illuminate\Foundation\Http\FormRequest;

class AnomalyQueryRequest extends FormRequest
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
            'specimen_id' => ['nullable', 'integer', 'min:1'],
            'anomaly_type' => ['nullable', 'string', 'in:damaged,lost'],
            'status' => ['nullable', 'string', 'in:pending_repair,repaired,scrapped,registered'],
            'source_type' => ['nullable', 'string', 'in:borrow_return,inventory_adjustment'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'specimen_id.integer' => '标本ID必须为整数',
            'specimen_id.min' => '标本ID不合法',
            'anomaly_type.in' => '异常类型不合法',
            'status.in' => '异常状态不合法',
            'source_type.in' => '异常来源不合法',
            'page.integer' => '页码必须为整数',
            'page.min' => '页码必须大于0',
            'page_size.integer' => '每页数量必须为整数',
            'page_size.min' => '每页数量必须大于0',
            'page_size.max' => '每页数量不能超过100',
        ];
    }
}
