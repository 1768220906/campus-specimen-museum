<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SystemSettingSeeder extends Seeder
{
    /**
     * Seed the single system_settings row (id = 1) with default museum configuration.
     */
    public function run(): void
    {
        $now = now();

        DB::table('system_settings')->updateOrInsert(
            ['id' => 1],
            [
                'museum_name' => '校园标本馆',
                'museum_intro' => '校园标本馆是集标本收藏、教学科研与科普教育于一体的综合性自然科学场馆，馆藏涵盖植物标本、动物标本、昆虫标本、矿物岩石标本、古生物化石等类别，面向师生和社会公众开放参观与科普活动。',
                'opening_hours' => '周二至周日 09:00-17:00（16:30停止入馆）',
                'closed_day_note' => '每周一闭馆维护，法定节假日及寒暑假开放安排以最新公告为准。',
                'address' => '学府路1号校园标本馆（图书馆东侧）',
                'contact_phone' => '0591-22861234',
                'advance_booking_days' => 14,
                'max_reservation_people' => 15,
                'updated_at' => $now,
            ]
        );
    }
}
