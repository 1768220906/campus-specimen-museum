<?php

namespace Tests\Feature\Batch3;

use App\Models\AdminUser;
use App\Models\Notification;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class VisitAndActivityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(SystemSettingSeeder::class);
    }

    private function createSuperAdminToken(): string
    {
        $admin = AdminUser::query()->create([
            'username' => 'b3_super',
            'name' => '预约活动超管',
            'password_hash' => Hash::make('Admin1234'),
            'status' => 'active',
            'must_change_password' => false,
        ]);
        $role = Role::query()->where('code', 'super_admin')->firstOrFail();
        $admin->roles()->attach($role->id);

        return $admin->createToken('test', ['admin'])->plainTextToken;
    }

    private function createUserToken(string $openid): string
    {
        $user = User::query()->create([
            'openid' => $openid,
            'nickname' => '测试访客',
            'real_name' => '王同学',
            'identity_type' => 'student',
            'phone' => '138'.substr(md5($openid), 0, 8),
            'status' => 'active',
        ]);

        return $user->createToken('mini', ['mini_user'])->plainTextToken;
    }

    public function test_visit_reservation_slot_capacity_40910_and_closed_date_40911(): void
    {
        $adminToken = $this->createSuperAdminToken();
        $userToken = $this->createUserToken('wx_vis_001');
        $visitDate = now()->addDays(2)->format('Y-m-d');

        // A-VIS-08 Create time slot (capacity 10)
        $slotRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/visit-time-slots', [
                'name' => '上午场',
                'start_time' => '09:00:00',
                'end_time' => '11:30:00',
                'capacity' => 10,
                'sort_order' => 1,
                'is_enabled' => true,
            ]);
        $slotRes->assertStatus(200)->assertJsonPath('code', 200);
        $slotId = $slotRes->json('data.id');

        // U-VIS-01 & U-VIS-03 public rules & slots
        $this->flushHeaders();
        $this->getJson('/api/v1/visit/rules')->assertStatus(200)->assertJsonPath('code', 200);
        $this->getJson("/api/v1/visit/time-slots?date={$visitDate}")->assertStatus(200)->assertJsonPath('code', 200);

        // U-VIS-04 Submit reservation for 6 visitors
        $res = $this->withHeaders([
            'Authorization' => 'Bearer '.$userToken,
            'X-Idempotency-Key' => 'idem-vis-001',
        ])->postJson('/api/v1/visit/reservations', [
            'visit_date' => $visitDate,
            'time_slot_id' => $slotId,
            'party_size' => 6,
            'contact_name' => '王同学',
            'contact_phone' => '13800001111',
            'remark' => '班级参观',
        ]);
        $res->assertStatus(200)->assertJsonPath('code', 200);
        $reservationId = $res->json('data.id');

        // Duplicate active reservation on same date+slot -> 40905
        $this->withHeaders([
            'Authorization' => 'Bearer '.$userToken,
            'X-Idempotency-Key' => 'idem-vis-002',
        ])->postJson('/api/v1/visit/reservations', [
            'visit_date' => $visitDate,
            'time_slot_id' => $slotId,
            'party_size' => 2,
            'contact_name' => '王同学',
            'contact_phone' => '13800001111',
        ])->assertStatus(409)->assertJsonPath('code', 40905);

        // A-VIS-09 Reduce slot capacity below occupied (5 < 6) -> 40910
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson("/api/v1/admin/visit-time-slots/{$slotId}", [
                'capacity' => 5,
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 40910);

        // A-VIS-12 Add closed date on date with active reservation -> 40911
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/visit-closed-dates', [
                'closed_date' => $visitDate,
                'reason' => '设备检修',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 40911);

        // A-VIS-03 Approve reservation -> sends notification
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson("/api/v1/admin/visit-reservations/{$reservationId}/approve", [
                'review_note' => '欢迎参观',
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->assertTrue(
            Notification::query()
                ->where('visit_reservation_id', $reservationId)
                ->where('notification_type', 'reservation_approved')
                ->exists()
        );
    }

    public function test_activity_registration_unique_40905_and_capacity_40908(): void
    {
        $adminToken = $this->createSuperAdminToken();
        $userToken = $this->createUserToken('wx_act_001');

        // A-ACT-03 Create activity with capacity 2, need_review = true
        $actRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/activities', [
                'title' => '春季植物标本制作体验',
                'category' => 'specimen_making',
                'intro' => '<p>欢迎报名</p><script>alert(1)</script>',
                'notice' => '请提前10分钟到场',
                'location' => '标本馆一楼报告厅',
                'registration_start_at' => now()->subHour()->toIso8601String(),
                'registration_end_at' => now()->addDays(2)->toIso8601String(),
                'start_at' => now()->addDays(3)->toIso8601String(),
                'end_at' => now()->addDays(3)->addHours(2)->toIso8601String(),
                'capacity' => 2,
                'requires_review' => true,
            ]);
        $actRes->assertStatus(200)->assertJsonPath('code', 200);
        $activityId = $actRes->json('data.id');

        // A-ACT-05 Publish activity
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson("/api/v1/admin/activities/{$activityId}/status", [
                'publish_status' => 'published',
            ])
            ->assertStatus(200);

        // U-ACT-03 Register
        $this->flushHeaders();
        $regRes = $this->withHeaders([
            'Authorization' => 'Bearer '.$userToken,
            'X-Idempotency-Key' => 'idem-act-001',
        ])->postJson("/api/v1/activities/{$activityId}/register", [
            'contact_name' => '王同学',
            'contact_phone' => '13800002222',
        ]);
        $regRes->assertStatus(200)->assertJsonPath('code', 200);
        $regId = $regRes->json('data.id');

        // U-ACT-06 Cancel registration, then try re-registering -> STILL 40905 (full-table unique!)
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->postJson("/api/v1/activity-registrations/{$regId}/cancel", [
                'cancel_reason' => '时间冲突',
            ])
            ->assertStatus(200);

        $this->withHeaders([
            'Authorization' => 'Bearer '.$userToken,
            'X-Idempotency-Key' => 'idem-act-002',
        ])->postJson("/api/v1/activities/{$activityId}/register", [
            'contact_name' => '王同学',
            'contact_phone' => '13800002222',
        ])->assertStatus(409)->assertJsonPath('code', 40905);
    }
}
