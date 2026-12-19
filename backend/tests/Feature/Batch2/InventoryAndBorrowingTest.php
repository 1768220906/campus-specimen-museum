<?php

namespace Tests\Feature\Batch2;

use App\Models\AdminUser;
use App\Models\Notification;
use App\Models\Role;
use App\Models\Specimen;
use App\Models\SpecimenCategory;
use App\Models\SpecimenInventoryAnomaly;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class InventoryAndBorrowingTest extends TestCase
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
            'username' => 'b2_super',
            'name' => '库存借用超管',
            'password_hash' => Hash::make('Admin1234'),
            'status' => 'active',
            'must_change_password' => false,
        ]);
        $role = Role::query()->where('code', 'super_admin')->firstOrFail();
        $admin->roles()->attach($role->id);

        return $admin->createToken('test', ['admin'])->plainTextToken;
    }

    private function createUserAndToken(): array
    {
        $user = User::query()->create([
            'openid' => 'wx_b2_user_001',
            'nickname' => '借用同学',
            'real_name' => '李同学',
            'identity_type' => 'student',
            'student_staff_no' => '20260001',
            'college' => '生命科学学院',
            'phone' => '13900139000',
            'status' => 'active',
        ]);

        return [$user, $user->createToken('mini', ['mini_user'])->plainTextToken];
    }

    public function test_full_inventory_and_borrowing_return_and_anomaly_lifecycle(): void
    {
        $adminToken = $this->createSuperAdminToken();
        [, $userToken] = $this->createUserAndToken();

        $cat = SpecimenCategory::query()->create([
            'name' => '昆虫标本',
            'code' => 'insect',
            'sort_order' => 1,
            'is_enabled' => true,
        ]);

        $specimen = Specimen::query()->create([
            'specimen_code' => 'SP-INV-001',
            'name' => '金斑喙凤蝶标本',
            'scientific_name' => 'Teinopalpus aureus',
            'category_id' => $cat->id,
            'display_status' => 'published',
            'allow_borrow' => true,
            'total_quantity' => 0,
            'available_quantity' => 0,
            'borrowed_quantity' => 0,
            'abnormal_pending_quantity' => 0,
        ]);

        // 1. A-INV-03 Inbound 10 units with idempotency key
        $inbound1 = $this->withHeaders([
            'Authorization' => 'Bearer '.$adminToken,
            'X-Idempotency-Key' => 'idem-inbound-001',
        ])->postJson('/api/v1/admin/inventory/inbound', [
            'specimen_id' => $specimen->id,
            'quantity' => 10,
            'reason' => '新批次入库',
        ]);
        $inbound1->assertStatus(200)->assertJsonPath('code', 200);

        // Replay same idempotency key does NOT double-add stock
        $inbound2 = $this->withHeaders([
            'Authorization' => 'Bearer '.$adminToken,
            'X-Idempotency-Key' => 'idem-inbound-001',
        ])->postJson('/api/v1/admin/inventory/inbound', [
            'specimen_id' => $specimen->id,
            'quantity' => 10,
            'reason' => '新批次入库',
        ]);
        $inbound2->assertStatus(200)->assertJsonPath('code', 200);

        $specimen->refresh();
        $this->assertSame(10, $specimen->total_quantity);
        $this->assertSame(10, $specimen->available_quantity);

        // 2. U-BRW-01 Submit borrowing for 4 units (does NOT deduct stock)
        $this->flushHeaders();
        $brwRes = $this->withHeaders([
            'Authorization' => 'Bearer '.$userToken,
            'X-Idempotency-Key' => 'idem-brw-001',
        ])->postJson('/api/v1/borrowings', [
            'specimen_id' => $specimen->id,
            'request_quantity' => 4,
            'purpose_type' => 'teaching',
            'purpose_detail' => '实验课教学展示',
            'planned_borrow_date' => now()->addDays(1)->format('Y-m-d'),
            'expected_return_date' => now()->addDays(7)->format('Y-m-d'),
            'contact_name' => '李同学',
            'contact_phone' => '13900139000',
        ]);
        $brwRes->assertStatus(200)->assertJsonPath('code', 200);
        $borrowingId = $brwRes->json('data.id');

        $specimen->refresh();
        $this->assertSame(10, $specimen->available_quantity);
        $this->assertSame(0, $specimen->borrowed_quantity);

        // 3. A-BRW-04 Approve borrowing -> pending_lend + notification
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson("/api/v1/admin/borrowings/{$borrowingId}/approve", [
                'review_note' => '同意借用',
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->assertTrue(
            Notification::query()
                ->where('specimen_borrowing_id', $borrowingId)
                ->where('notification_type', 'borrowing_approved')
                ->exists()
        );

        // 4. A-BRW-07 Lend 4 units -> deducts available, increments borrowed
        $this->withHeaders([
            'Authorization' => 'Bearer '.$adminToken,
            'X-Idempotency-Key' => 'idem-lend-001',
        ])->postJson("/api/v1/admin/borrowings/{$borrowingId}/lend", [
            'actual_quantity' => 4,
            'lent_at' => now()->toIso8601String(),
            'remark' => '当面核对借出',
        ])->assertStatus(200)->assertJsonPath('code', 200);

        $specimen->refresh();
        $this->assertSame(10, $specimen->total_quantity);
        $this->assertSame(6, $specimen->available_quantity);
        $this->assertSame(4, $specimen->borrowed_quantity);
        $this->assertSame(0, $specimen->abnormal_pending_quantity);

        // 5. A-BRW-08 Mixed return: normal=2, damaged=1, lost=1
        $this->withHeaders([
            'Authorization' => 'Bearer '.$adminToken,
            'X-Idempotency-Key' => 'idem-ret-001',
        ])->postJson("/api/v1/admin/borrowings/{$borrowingId}/returns", [
            'good_quantity' => 2,
            'damaged_quantity' => 1,
            'lost_quantity' => 1,
            'returned_at' => now()->toIso8601String(),
            'anomaly_note' => '1件翅膀破损需修复，1件遗失',
        ])->assertStatus(200)->assertJsonPath('code', 200);

        $specimen->refresh();
        $this->assertSame(9, $specimen->total_quantity);
        $this->assertSame(8, $specimen->available_quantity);
        $this->assertSame(0, $specimen->borrowed_quantity);
        $this->assertSame(1, $specimen->abnormal_pending_quantity);

        // 6. A-INV-08 Repair damaged anomaly -> available=9, abnormal_pending=0
        $damagedAnomaly = SpecimenInventoryAnomaly::query()
            ->where('specimen_id', $specimen->id)
            ->where('anomaly_type', 'damaged')
            ->firstOrFail();

        $this->withHeaders([
            'Authorization' => 'Bearer '.$adminToken,
            'X-Idempotency-Key' => 'idem-repair-001',
        ])->postJson("/api/v1/admin/inventory/anomalies/{$damagedAnomaly->id}/repair-complete", [
            'processing_note' => '修复完成入库',
        ])->assertStatus(200)->assertJsonPath('code', 200);

        $specimen->refresh();
        $this->assertSame(9, $specimen->total_quantity);
        $this->assertSame(9, $specimen->available_quantity);
        $this->assertSame(0, $specimen->abnormal_pending_quantity);

        // 7. Lost anomaly CANNOT be repaired or scrapped -> 40907
        $lostAnomaly = SpecimenInventoryAnomaly::query()
            ->where('specimen_id', $specimen->id)
            ->where('anomaly_type', 'lost')
            ->firstOrFail();

        $this->withHeaders([
            'Authorization' => 'Bearer '.$adminToken,
            'X-Idempotency-Key' => 'idem-lost-repair-001',
        ])->postJson("/api/v1/admin/inventory/anomalies/{$lostAnomaly->id}/repair-complete", [
            'processing_note' => '尝试修复丢失',
        ])->assertStatus(409)->assertJsonPath('code', 40907);
    }
}
