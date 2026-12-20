<?php

namespace Tests\Feature\Batch1;

use App\Models\AdminUser;
use App\Models\Role;
use App\Models\SpecimenImage;
use App\Models\SystemSetting;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Batch1CoreApisTest extends TestCase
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
            'username' => 'b1_super',
            'name' => '测试超管',
            'password_hash' => Hash::make('Admin1234'),
            'status' => 'active',
            'must_change_password' => false,
        ]);
        $role = Role::query()->where('code', 'super_admin')->firstOrFail();
        $admin->roles()->attach($role->id);

        return $admin->createToken('test', ['admin'])->plainTextToken;
    }

    private function createMiniUser(): array
    {
        $user = User::query()->create([
            'openid' => 'wx_b1_user_001',
            'nickname' => '测试同学',
            'status' => 'active',
        ]);
        $token = $user->createToken('mini', ['mini_user'])->plainTextToken;

        return [$user, $token];
    }

    public function test_user_profile_phone_bind_and_admin_disable_revokes_token(): void
    {
        [$user, $userToken] = $this->createMiniUser();
        $adminToken = $this->createSuperAdminToken();

        // U-USER-02 update profile
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->patchJson('/api/v1/user/profile', [
                'real_name' => '张同学',
                'identity_type' => 'other_campus',
                'college' => '生命科学学院',
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // U-USER-03 send phone code + U-USER-04 bind phone
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->postJson('/api/v1/user/phone-code', ['phone' => '13800138000'])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->postJson('/api/v1/user/bind-phone', [
                'phone' => '13800138000',
                'code' => '123456',
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // U-USER-05 overview
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->getJson('/api/v1/user/overview')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // A-USR-01 list & A-USR-03 disable user -> revokes user token
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/users')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson("/api/v1/admin/users/{$user->id}/status", ['status' => 'disabled'])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // Disabled user token rejected
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->getJson('/api/v1/user/profile')
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);
    }

    public function test_system_settings_50301_when_row_missing(): void
    {
        $adminToken = $this->createSuperAdminToken();

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/system-settings')
            ->assertStatus(200)
            ->assertJsonPath('data.reminder_advance_hours', 24);

        SystemSetting::query()->where('id', 1)->delete();

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/system-settings')
            ->assertStatus(503)
            ->assertJsonPath('code', 50301);
    }

    public function test_specimen_admin_lifecycle_and_public_view_dedup_and_favorites(): void
    {
        [, $userToken] = $this->createMiniUser();
        $adminToken = $this->createSuperAdminToken();

        // A-SCAT-03 create category
        $catRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/specimen-categories', [
                'name' => '植物标本',
                'code' => 'plant',
                'sort_order' => 1,
                'is_enabled' => true,
            ]);
        $catRes->assertStatus(200)->assertJsonPath('code', 200);
        $catId = $catRes->json('data.id');

        // A-SP-03 create specimen
        $spRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/specimens', [
                'specimen_code' => 'SP-2026-0001',
                'name' => '银杏叶腊叶标本',
                'scientific_name' => 'Ginkgo biloba',
                'category_id' => $catId,
                'source' => '校园采集',
                'storage_location' => 'A区-01柜',
                'is_borrowable' => true,
            ]);
        $spRes->assertStatus(200)->assertJsonPath('code', 200);
        $spId = $spRes->json('data.id');

        // Category referenced by specimen cannot be deleted -> 40901
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->deleteJson("/api/v1/admin/specimen-categories/{$catId}")
            ->assertStatus(409)
            ->assertJsonPath('code', 40901);

        // A-SP-05 publish specimen
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson("/api/v1/admin/specimens/{$spId}/status", ['display_status' => 'published'])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // Optional-auth endpoint with invalid token MUST return 40101 (never downgrade to guest)
        $this->withHeader('Authorization', 'Bearer invalid_garbage_token')
            ->getJson("/api/v1/specimens/{$spId}")
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);

        // Guest detail view increments view_count once and returns X-Visitor-Id
        $this->flushHeaders();
        $guestView1 = $this->getJson("/api/v1/specimens/{$spId}");
        $guestView1->assertStatus(200)->assertJsonPath('data.view_count', 1);
        $visitorId = $guestView1->headers->get('X-Visitor-Id');
        $this->assertNotEmpty($visitorId);

        // Repeat guest view within 30 min does NOT increment view_count
        $this->flushHeaders();
        $this->withHeader('X-Visitor-Id', $visitorId)
            ->getJson("/api/v1/specimens/{$spId}")
            ->assertStatus(200)
            ->assertJsonPath('data.view_count', 1);

        // Authenticated user view increments view_count to 2 and records browse history
        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->getJson("/api/v1/specimens/{$spId}")
            ->assertStatus(200)
            ->assertJsonPath('data.view_count', 2);

        // Favorite + list favorites + clear browse history (does NOT decrement view_count)
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->postJson("/api/v1/specimens/{$spId}/favorite")
            ->assertStatus(200);

        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->getJson('/api/v1/user/favorites?target_type=specimen')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items');

        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->deleteJson('/api/v1/user/browse-history')
            ->assertStatus(200);

        // view_count remains 2 after clearing personal browse history
        $this->flushHeaders();
        $this->withHeader('X-Visitor-Id', $visitorId)
            ->getJson("/api/v1/specimens/{$spId}")
            ->assertStatus(200)
            ->assertJsonPath('data.view_count', 2);
    }

    public function test_specimen_list_borrowable_and_detail_with_images(): void
    {
        $adminToken = $this->createSuperAdminToken();

        $catRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/specimen-categories', [
                'name' => '植物标本',
                'code' => 'plant',
                'sort_order' => 1,
                'is_enabled' => true,
            ]);
        $catRes->assertStatus(200)->assertJsonPath('code', 200);
        $catId = $catRes->json('data.id');

        // Borrowable specimen with available stock
        $borrowableRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/specimens', [
                'specimen_code' => 'SP-2026-0101',
                'name' => '可借用标本',
                'scientific_name' => 'Ginkgo biloba',
                'category_id' => $catId,
                'allow_borrow' => true,
                'initial_quantity' => 2,
            ]);
        $borrowableRes->assertStatus(200)->assertJsonPath('code', 200);
        $borrowableId = $borrowableRes->json('data.id');

        // Non-borrowable specimen
        $nonBorrowableRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/specimens', [
                'specimen_code' => 'SP-2026-0102',
                'name' => '不可借用标本',
                'scientific_name' => 'Ginkgo biloba',
                'category_id' => $catId,
                'allow_borrow' => false,
                'initial_quantity' => 2,
            ]);
        $nonBorrowableRes->assertStatus(200)->assertJsonPath('code', 200);

        foreach ([$borrowableId, $nonBorrowableRes->json('data.id')] as $id) {
            $this->withHeader('Authorization', 'Bearer '.$adminToken)
                ->patchJson("/api/v1/admin/specimens/{$id}/status", ['display_status' => 'published'])
                ->assertStatus(200)
                ->assertJsonPath('code', 200);
        }

        $this->flushHeaders();
        $listRes = $this->getJson('/api/v1/specimens?page=1&page_size=10&borrowable=true');
        $listRes->assertStatus(200)
            ->assertJsonPath('code', 200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.id', $borrowableId)
            ->assertJsonPath('data.items.0.borrowable', true);

        // Detail returns images with image_url when specimen has image records
        SpecimenImage::query()->create([
            'specimen_id' => $borrowableId,
            'image_path' => 'specimens/test-cover.jpg',
            'original_name' => 'test-cover.jpg',
            'mime_type' => 'image/jpeg',
            'file_size_bytes' => 1024,
            'sort_order' => 0,
            'is_cover' => true,
        ]);

        $this->flushHeaders();
        $detailRes = $this->getJson("/api/v1/specimens/{$borrowableId}");
        $detailRes->assertStatus(200)
            ->assertJsonPath('code', 200)
            ->assertJsonCount(1, 'data.images')
            ->assertJsonStructure([
                'data' => [
                    'images' => [
                        ['id', 'image_url'],
                    ],
                ],
            ]);
        $this->assertNotEmpty($detailRes->json('data.images.0.image_url'));
    }
}
