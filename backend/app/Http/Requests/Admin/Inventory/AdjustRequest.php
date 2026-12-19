<?php

namespace App\Http\Requests\Admin\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class AdjustRequest extends FormRequest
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
            'specimen_id' => ['required', 'integer', 'min:1'],
            'adjustment_type' => ['required', 'string', 'in:increase,decrease,transfer_to_abnormal'],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:1000'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $reason = $this->input('reason');
            if (is_string($reason) && trim($reason) === '') {
                $validator->errors()->add('reason', '调整原因不能为空');
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'specimen_id.required' => '标本ID不能为空',
            'specimen_id.integer' => '标本ID必须为整数',
            'specimen_id.min' => '标本ID不合法',
            'adjustment_type.required' => '调整类型不能为空',
            'adjustment_type.in' => '调整类型不合法',
            'quantity.required' => '调整数量不能为空',
            'quantity.integer' => '调整数量必须为整数',
            'quantity.min' => '调整数量必须大于0',
            'reason.required' => '调整原因不能为空',
            'reason.max' => '调整原因长度不能超过1000个字符',
        ];
    }
}
