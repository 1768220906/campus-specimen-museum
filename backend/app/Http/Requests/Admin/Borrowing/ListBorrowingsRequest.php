<?php

namespace App\Http\Requests\Admin\Borrowing;

use App\Services\BorrowingService;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListBorrowingsRequest extends FormRequest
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
            'status' => [
                'nullable',
                'string',
                'max:200',
                function (string $attribute, mixed $value, Closure $fail): void {
                    foreach (explode(',', (string) $value) as $token) {
                        $token = trim($token);
                        if ($token !== '' && ! in_array($token, BorrowingService::STATUSES, true)) {
                            $fail('状态参数不合法');

                            return;
                        }
                    }
                },
            ],
            'overdue' => ['nullable', Rule::in(['0', '1', 0, 1])],
            'keyword' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
