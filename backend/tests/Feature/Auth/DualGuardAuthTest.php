<?php

namespace Tests\Feature\Auth;

use App\Models\AdminUser;
use App\Models\OperationLog;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DualGuardAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(SystemSettingSeeder::class);
    }

    private function createSuperAdmin(string $username = 'test_super', string $password = 'Secret1234'): AdminUser
    {
        $admin = AdminUser::query()->create([
            'username' => $username,
            'name' => '测试超管',
            'password_hash' => Hash::make($password),
            'status' => 'active',
            'must_change_password' => true,
        ]);

        $superRole = Role::query()->where('code', 'super_admin')->firstOrFail();
        $admin->roles()->attach($superRole->id);

        return $admin;
    }

    public function test_mini_user_wechat_login_and_logout_and_guard_isolation(): void
    {
        $login = $this->postJson('/api/v1/auth/wechat-login', [
            'code' => 'test_openid:wx_user_001',
        ]);

        $login->assertStatus(200)
            ->assertJsonPath('code', 200)
            ->assertJsonStructure([
                'code',
                'message',
                'request_id',
                'data' => ['token', 'token_type', 'expires_at', 'user'],
            ]);

        $userToken = $login->json('data.token');
        $this->assertNotEmpty($userToken);
        $this->assertArrayNotHasKey('openid', $login->json('data.user'));

        // Mini user token MUST NOT access admin routes (40101)
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->getJson('/api/v1/admin/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);

        // Logout revokes token
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // Revoked token rejected with 40101
        $this->withHeader('Authorization', 'Bearer '.$userToken)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);
    }

    public function test_disabled_mini_user_token_returns_40102(): void
    {
        $user = User::query()->create([
            'openid' => 'wx_disabled_user',
            'nickname' => '禁用测试用户',
            'status' => 'active',
        ]);

        $token = $user->createToken('mini-test', ['mini_user'])->plainTextToken;
        $user->update(['status' => 'disabled']);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(401)
            ->assertJsonPath('code', 40102);
    }

    public function test_admin_login_success_failure_40103_and_guard_isolation(): void
    {
        $admin = $this->createSuperAdmin('admin01', 'Admin1234');

        // Wrong password -> 40103 + login_failed log
        $this->postJson('/api/v1/admin/auth/login', [
            'username' => 'admin01',
            'password' => 'WrongPass1',
        ])->assertStatus(401)
            ->assertJsonPath('code', 40103);

        // Unknown username -> 40103 + login_failed log
        $this->postJson('/api/v1/admin/auth/login', [
            'username' => 'no_such_admin',
            'password' => 'Admin1234',
        ])->assertStatus(401)
            ->assertJsonPath('code', 40103);

        $this->assertEquals(2, OperationLog::query()->where('event_type', 'login_failed')->count());

        // Valid login -> 200 + login_success log
        $res = $this->postJson('/api/v1/admin/auth/login', [
            'username' => 'admin01',
            'password' => 'Admin1234',
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('code', 200)
            ->assertJsonPath('data.admin.username', 'admin01')
            ->assertJsonPath('data.admin.must_change_password', true);

        $adminToken = $res->json('data.token');
        $this->assertNotEmpty($adminToken);
        $this->assertEquals(1, OperationLog::query()->where('event_type', 'login_success')->count());

        // Admin token MUST NOT access mini user routes (40101)
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);

        // Admin me endpoint works
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // Disabled admin login still returns 40103 (never leaks disabled state)
        $admin->update(['status' => 'disabled']);
        $this->postJson('/api/v1/admin/auth/login', [
            'username' => 'admin01',
            'password' => 'Admin1234',
        ])->assertStatus(401)
            ->assertJsonPath('code', 40103);

        // Existing token for disabled admin returns 40102
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/v1/admin/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('code', 40102);
    }

    public function test_admin_change_password_revokes_other_tokens_only(): void
    {
        $admin = $this->createSuperAdmin('admin02', 'OldPass123');
        $tokenA = $admin->createToken('session-a', ['admin'])->plainTextToken;
        $tokenB = $admin->createToken('session-b', ['admin'])->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->putJson('/api/v1/admin/auth/password', [
                'current_password' => 'OldPass123',
                'new_password' => 'NewPass456',
                'new_password_confirmation' => 'NewPass456',
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $admin->refresh();
        $this->assertFalse($admin->must_change_password);
        $this->assertTrue(Hash::check('NewPass456', $admin->password_hash));

        // Current token A still works
        $this->withHeader('Authorization', 'Bearer '.$tokenA)
            ->getJson('/api/v1/admin/auth/me')
            ->assertStatus(200);

        // Other token B is revoked
        $this->withHeader('Authorization', 'Bearer '.$tokenB)
            ->getJson('/api/v1/admin/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);
    }

    public function test_malformed_json_returns_40001(): void
    {
        $this->call(
            'POST',
            '/api/v1/admin/auth/login',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            '{"username": "broken_json'
        )->assertStatus(400)
            ->assertJsonPath('code', 40001);
    }
}
