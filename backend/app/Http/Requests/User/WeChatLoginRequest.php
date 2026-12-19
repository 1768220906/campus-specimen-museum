<?php

namespace App\Http\Requests\User;

use Illuminate\Foundation\Http\FormRequest;

class WeChatLoginRequest extends FormRequest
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
            'code' => ['required', 'string', 'min:1', 'max:128'],
            'nickname' => ['nullable', 'string', 'max:100'],
            'avatar_url' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'code.required' => 'code不能为空',
            'code.string' => 'code必须为字符串',
            'code.min' => 'code不能为空',
            'code.max' => 'code长度不能超过128个字符',
            'nickname.string' => 'nickname必须为字符串',
            'nickname.max' => 'nickname长度不能超过100个字符',
            'avatar_url.string' => 'avatar_url必须为字符串',
            'avatar_url.max' => 'avatar_url长度不能超过500个字符',
        ];
    }
}
