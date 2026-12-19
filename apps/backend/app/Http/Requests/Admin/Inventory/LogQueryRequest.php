<?php

namespace App\Http\Requests\Admin\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Validator;

class LogQueryRequest extends FormRequest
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
            'change_type' => [
                'nullable',
                'string',
                'in:inbound,adjust_increase,adjust_decrease,transfer_to_abnormal,borrow_out,return_good,return_damaged,return_lost,repair_completed,scrap_writeoff',
            ],
            'balance_type' => ['nullable', 'string', 'in:total,available,borrowed,abnormal_pending'],
            'operation_no' => ['nullable', 'string', 'max:40'],
            'borrowing_id' => ['nullable', 'integer', 'min:1'],
            'borrowing_return_id' => ['nullable', 'integer', 'min:1'],
            'anomaly_id' => ['nullable', 'integer', 'min:1'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->has('date_from') || $validator->errors()->has('date_to')) {
                return;
            }

            $dateFrom = $this->input('date_from');
            $dateTo = $this->input('date_to');
            if (! is_string($dateFrom) || trim($dateFrom) === '' || ! is_string($dateTo) || trim($dateTo) === '') {
                return;
            }

            if (Carbon::parse($dateTo)->lt(Carbon::parse($dateFrom))) {
                $validator->errors()->add('date_to', '结束日期不能早于开始日期');
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'specimen_id.integer' => '标本ID必须为整数',
            'specimen_id.min' => '标本ID不合法',
            'change_type.in' => '流水类型不合法',
            'balance_type.in' => '指标类型不合法',
            'borrowing_id.integer' => '借用申请ID必须为整数',
            'borrowing_return_id.integer' => '归还记录ID必须为整数',
            'anomaly_id.integer' => '异常记录ID必须为整数',
            'date_from.date' => '开始日期格式不正确',
            'date_to.date' => '结束日期格式不正确',
            'date_to.after_or_equal' => '结束日期不能早于开始日期',
            'page.integer' => '页码必须为整数',
            'page.min' => '页码必须大于0',
            'page_size.integer' => '每页数量必须为整数',
            'page_size.min' => '每页数量必须大于0',
            'page_size.max' => '每页数量不能超过100',
        ];
    }
}
