<?php

namespace App\Http\Requests\User\Borrowing;

use Illuminate\Foundation\Http\FormRequest;

class UploadBorrowingAttachmentRequest extends FormRequest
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
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'file.required' => '请选择要上传的证明材料',
            'file.file' => '上传文件无效',
        ];
    }
}
