<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class AdminLoginRequest extends FormRequest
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
            'username' => ['required', 'string', 'min:1', 'max:64'],
            'password' => ['required', 'string', 'min:8', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'username.required' => 'username不能为空',
            'username.string' => 'username必须为字符串',
            'username.min' => 'username不能为空',
            'username.max' => 'username长度不能超过64个字符',
            'password.required' => 'password不能为空',
            'password.string' => 'password必须为字符串',
            'password.min' => 'password长度不能少于8个字符',
            'password.max' => 'password长度不能超过100个字符',
        ];
    }
}
