<?php

namespace App\Http\Requests\Admin\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class InboundRequest extends FormRequest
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
            'quantity' => ['required', 'integer', 'min:1'],
            'storage_location' => ['nullable', 'string', 'max:255'],
            'reason' => ['required', 'string', 'max:1000'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $reason = $this->input('reason');
            if (is_string($reason) && trim($reason) === '') {
                $validator->errors()->add('reason', '入库原因不能为空');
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
            'quantity.required' => '入库数量不能为空',
            'quantity.integer' => '入库数量必须为整数',
            'quantity.min' => '入库数量必须大于0',
            'storage_location.string' => '存放位置必须为字符串',
            'storage_location.max' => '存放位置长度不能超过255个字符',
            'reason.required' => '入库原因不能为空',
            'reason.max' => '入库原因长度不能超过1000个字符',
        ];
    }
}
