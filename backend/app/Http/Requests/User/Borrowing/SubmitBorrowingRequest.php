<?php

namespace App\Http\Requests\User\Borrowing;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SubmitBorrowingRequest extends FormRequest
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
            'request_quantity' => ['required', 'integer', 'min:1'],
            'purpose_type' => ['required', 'string', Rule::in(['teaching', 'research', 'campus_display', 'other'])],
            'purpose_detail' => ['nullable', 'string', 'max:1000'],
            'planned_borrow_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:today'],
            'expected_return_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:planned_borrow_date'],
            'contact_name' => ['required', 'string', 'max:50'],
            'contact_phone' => ['required', 'string', 'max:20'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'specimen_id.required' => '标本ID不能为空',
            'specimen_id.integer' => '标本ID必须为整数',
            'specimen_id.min' => '标本ID必须为正整数',
            'request_quantity.required' => '申请数量不能为空',
            'request_quantity.integer' => '申请数量必须为整数',
            'request_quantity.min' => '申请数量必须大于0',
            'purpose_type.required' => '用途类型不能为空',
            'purpose_type.in' => '用途类型不合法',
            'purpose_detail.max' => '用途说明不能超过1000个字符',
            'planned_borrow_date.required' => '预计借用日期不能为空',
            'planned_borrow_date.date_format' => '预计借用日期格式不正确',
            'planned_borrow_date.after_or_equal' => '预计借用日期不能早于当天',
            'expected_return_date.required' => '预计归还日期不能为空',
            'expected_return_date.date_format' => '预计归还日期格式不正确',
            'expected_return_date.after_or_equal' => '归还日期不能早于借用日期',
            'contact_name.required' => '联系人姓名不能为空',
            'contact_name.max' => '联系人姓名不能超过50个字符',
            'contact_phone.required' => '联系电话不能为空',
            'contact_phone.max' => '联系电话不能超过20个字符',
        ];
    }
}
