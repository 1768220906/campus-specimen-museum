<?php

namespace App\Enums;

enum RoleCode: string
{
    case SUPER_ADMIN = 'super_admin';
    case SPECIMEN_ADMIN = 'specimen_admin';
    case RESERVATION_ADMIN = 'reservation_admin';
    case BORROWING_ADMIN = 'borrowing_admin';
    case CONTENT_ADMIN = 'content_admin';

    public function label(): string
    {
        return match ($this) {
            self::SUPER_ADMIN => '超级管理员',
            self::SPECIMEN_ADMIN => '标本管理员',
            self::RESERVATION_ADMIN => '预约管理员',
            self::BORROWING_ADMIN => '借用管理员',
            self::CONTENT_ADMIN => '内容管理员',
        };
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
