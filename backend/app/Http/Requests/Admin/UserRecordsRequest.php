<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UserRecordsRequest extends FormRequest
{
    /** @var array<string, list<string>> */
    private const STATUSES_BY_TYPE = [
        'reservation' => ['pending_review', 'approved', 'rejected', 'cancelled', 'completed'],
        'borrowing' => ['pending_review', 'pending_lend', 'borrowed', 'partially_returned', 'returned', 'rejected', 'cancelled'],
        'activity_registration' => ['pending_review', 'approved', 'rejected', 'cancelled', 'attended', 'no_show'],
    ];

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
            'type' => ['required', 'string', 'in:reservation,borrowing,activity_registration'],
            'status' => ['nullable', 'string'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $type = $this->input('type');
            $status = $this->input('status');

            if (is_string($type) && isset(self::STATUSES_BY_TYPE[$type]) && $status !== null) {
                if (! is_string($status) || ! in_array($status, self::STATUSES_BY_TYPE[$type], true)) {
                    $validator->errors()->add('status', '状态筛选不合法');
                }
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'type.required' => '档案类型不能为空',
            'type.in' => '不支持的档案类型',
            'page.integer' => '页码必须为整数',
            'page.min' => '页码必须大于0',
            'page_size.integer' => '每页数量必须为整数',
            'page_size.min' => '每页数量必须大于0',
        ];
    }
}
