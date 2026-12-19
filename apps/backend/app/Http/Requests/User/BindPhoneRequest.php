<?php

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;

class BindPhoneRequest extends FormRequest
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
            'phone' => ['required', 'string', 'regex:/^1[3-9][0-9]{9}$/'],
            'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'phone.required' => '手机号不能为空',
            'phone.string' => '手机号必须为字符串',
            'phone.regex' => '手机号格式不正确',
            'code.required' => '验证码不能为空',
            'code.string' => '验证码必须为字符串',
            'code.regex' => '验证码必须为6位数字',
        ];
    }
}
