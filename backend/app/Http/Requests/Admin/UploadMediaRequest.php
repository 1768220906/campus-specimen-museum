<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UploadMediaRequest extends FormRequest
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
            'file' => ['required', 'file'],
            'usage' => ['required', 'string', 'in:specimen_category,article_cover,activity_cover,banner'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'file.required' => '请选择要上传的图片',
            'file.file' => '上传文件无效',
            'usage.required' => '图片用途不能为空',
            'usage.in' => '不支持的图片用途',
        ];
    }
}
