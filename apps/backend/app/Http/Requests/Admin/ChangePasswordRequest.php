<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ChangePasswordRequest extends FormRequest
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
            'current_password' => ['required', 'string'],
            'new_password' => [
                'required',
                'string',
                'min:8',
                'max:20',
                'regex:/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]+$/',
                'different:current_password',
            ],
            'new_password_confirmation' => ['required', 'string', 'same:new_password'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'current_password.required' => 'current_password不能为空',
            'current_password.string' => 'current_password必须为字符串',
            'new_password.required' => 'new_password不能为空',
            'new_password.string' => 'new_password必须为字符串',
            'new_password.min' => '新密码长度不能少于8个字符',
            'new_password.max' => '新密码长度不能超过20个字符',
            'new_password.regex' => '新密码必须为8～20位字母与数字组合',
            'new_password.different' => '新密码不能与原密码相同',
            'new_password_confirmation.required' => 'new_password_confirmation不能为空',
            'new_password_confirmation.string' => 'new_password_confirmation必须为字符串',
            'new_password_confirmation.same' => '两次输入的新密码不一致',
        ];
    }
}
