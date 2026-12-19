<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateSystemSettingRequest extends FormRequest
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
            'museum_name' => ['required', 'string', 'max:150'],
            'museum_intro' => ['required', 'string'],
            'opening_hours' => ['required', 'string', 'max:255'],
            'closed_day_note' => ['present', 'nullable', 'string', 'max:255'],
            'address' => ['required', 'string', 'max:255'],
            'contact_phone' => ['required', 'string', 'max:30'],
            'advance_booking_days' => ['required', 'integer', 'min:1', 'max:32767'],
            'max_reservation_people' => ['required', 'integer', 'min:1', 'max:32767'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($this->exists('id')) {
                $validator->errors()->add('id', '不允许提交id');
            }

            foreach (['museum_name', 'opening_hours', 'address', 'contact_phone'] as $field) {
                $value = $this->input($field);
                if (is_string($value) && trim($value) === '') {
                    $validator->errors()->add($field, $field.'不能为空');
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
            'museum_name.required' => '场馆名称不能为空',
            'museum_name.max' => '场馆名称长度不能超过150个字符',
            'museum_intro.required' => '场馆简介不能为空',
            'opening_hours.required' => '开放时间不能为空',
            'opening_hours.max' => '开放时间长度不能超过255个字符',
            'closed_day_note.present' => '闭馆说明必须提交',
            'closed_day_note.max' => '闭馆说明长度不能超过255个字符',
            'address.required' => '地址不能为空',
            'address.max' => '地址长度不能超过255个字符',
            'contact_phone.required' => '联系电话不能为空',
            'contact_phone.max' => '联系电话长度不能超过30个字符',
            'advance_booking_days.required' => '预约提前天数不能为空',
            'advance_booking_days.integer' => '预约提前天数必须为整数',
            'advance_booking_days.min' => '必须大于0',
            'advance_booking_days.max' => '预约提前天数超出范围',
            'max_reservation_people.required' => '单次预约人数上限不能为空',
            'max_reservation_people.integer' => '单次预约人数上限必须为整数',
            'max_reservation_people.min' => '必须大于0',
            'max_reservation_people.max' => '单次预约人数上限超出范围',
        ];
    }
}
