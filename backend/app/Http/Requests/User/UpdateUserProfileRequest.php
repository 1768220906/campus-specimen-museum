<?php

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateUserProfileRequest extends FormRequest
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
            'real_name' => ['sometimes', 'nullable', 'string', 'max:50'],
            'nickname' => ['sometimes', 'nullable', 'string', 'max:100'],
            'avatar_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'identity_type' => ['sometimes', 'nullable', 'string', 'in:student,teacher,other_campus'],
            'student_staff_no' => ['sometimes', 'nullable', 'string', 'max:50'],
            'college' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $allowed = [
                'real_name',
                'nickname',
                'avatar_url',
                'identity_type',
                'student_staff_no',
                'college',
            ];

            $hasField = false;
            foreach ($allowed as $field) {
                if ($this->exists($field)) {
                    $hasField = true;
                    break;
                }
            }

            if (! $hasField) {
                $validator->errors()->add('payload', '至少需要提交一个可修改字段');
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'identity_type.in' => '身份类型不合法',
            'real_name.max' => '真实姓名长度不能超过50个字符',
            'nickname.max' => '昵称长度不能超过100个字符',
            'avatar_url.max' => '头像地址长度不能超过500个字符',
            'student_staff_no.max' => '学号工号长度不能超过50个字符',
            'college.max' => '学院长度不能超过100个字符',
        ];
    }
}
