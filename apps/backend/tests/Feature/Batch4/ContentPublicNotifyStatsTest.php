<?php

namespace Tests\Feature\Batch4;

use App\Models\AdminUser;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ContentPublicNotifyStatsTest extends TestCase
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
            'username' => 'b4_super',
            'name' => '内容统计超管',
            'password_hash' => Hash::make('Admin1234'),
            'status' => 'active',
            'must_change_password' => false,
        ]);
        $role = Role::query()->where('code', 'super_admin')->firstOrFail();
        $admin->roles()->attach($role->id);

        return $admin->createToken('test', ['admin'])->plainTextToken;
    }

    private function createMiniUserToken(): string
    {
        $user = User::query()->create([
            'openid' => 'wx_b4_user_001',
            'nickname' => '内容读者',
            'status' => 'active',
        ]);

        return $user->createToken('mini', ['mini_user'])->plainTextToken;
    }

    public function test_articles_announcements_banners_home_and_dashboard_stats(): void
    {
        $adminToken = $this->createSuperAdminToken();
        $userToken = $this->createMiniUserToken();

        // 1. A-ART-02 create article category + A-ART-07 create article (with XSS payload) + A-ART-09 publish
        $catRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/article-categories', [
                'name' => '植物科普',
                'sort_order' => 1,
                'is_enabled' => true,
            ]);
        $catRes->assertStatus(200)->assertJsonPath('code', 200);
        $catId = $catRes->json('data.id');

        $artRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/articles', [
                'category_id' => $catId,
                'title' => '认识校园活化石银杏',
                'author' => '标本馆科普组',
                'summary' => '银杏起源于中生代',
                'content' => '<p>银杏是珍贵的孑遗植物</p><script>alert(1)</script>',
            ]);
        $artRes->assertStatus(200)->assertJsonPath('code', 200);
        $artId = $artRes->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson("/api/v1/admin/articles/{$artId}/status", ['status' => 'published'])
            ->assertStatus(200);

        // U-ART-03 public article detail sanitizes XSS + 30-min dedup view_count
        $this->flushHeaders();
        $artView1 = $this->getJson("/api/v1/articles/{$artId}");
        $artView1->assertStatus(200)->assertJsonPath('data.view_count', 1);
        $this->assertStringNotContainsString('<script', (string) $artView1->json('data.content'));
        $visitorId = $artView1->headers->get('X-Visitor-Id');

        $this->withHeader('X-Visitor-Id', (string) $visitorId)
            ->getJson("/api/v1/articles/{$artId}")
            ->assertStatus(200)
            ->assertJsonPath('data.view_count', 1);

        // 2. A-ANN-03 create announcement + A-ANN-05 publish + U-ANN-02 EVERY view increments view_count
        $this->flushHeaders();
        $annRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/announcements', [
                'title' => '冬季开馆时间调整通知',
                'category' => 'open_notice',
                'publisher' => '校园标本馆',
                'content' => '<p>冬季开馆时间调整为9:00-17:00</p>',
                'is_pinned' => true,
            ]);
        $annRes->assertStatus(200)->assertJsonPath('code', 200);
        $annId = $annRes->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->patchJson("/api/v1/admin/announcements/{$annId}/status", ['status' => 'published'])
            ->assertStatus(200);

        $this->flushHeaders();
        $this->getJson("/api/v1/announcements/{$annId}")->assertStatus(200)->assertJsonPath('data.view_count', 1);
        $this->getJson("/api/v1/announcements/{$annId}")->assertStatus(200)->assertJsonPath('data.view_count', 2);

        // 3. A-BAN-02 create banner linking to announcement + U-PUB-01/02/03
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/admin/banners', [
                'title' => '开馆公告轮播',
                'image_path' => 'uploads/banners/winter.jpg',
                'target_type' => 'announcement',
                'target_id' => $annId,
                'sort_order' => 1,
                'is_enabled' => true,
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->flushHeaders();
        $this->getJson('/api/v1/home')->assertStatus(200)->assertJsonPath('code', 200);
        $this->getJson('/api/v1/banners')->assertStatus(200)->assertJsonCount(1, 'data.items');
        $this->getJson('/api/v1/public/settings')->assertStatus(200)->assertJsonPath('code', 200);

        // 4. User Notifications + Admin Notifications + Operation Logs + Dashboard & Stats
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->getJson('/api/v1/notifications/unread-count')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->flushHeaders();
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/notifications')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/operation-logs')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/statistics')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // 5. Reminder artisan command runs cleanly
        $this->artisan('museum:send-reminders')->assertExitCode(0);
    }
}
