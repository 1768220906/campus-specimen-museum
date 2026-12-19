<?php

namespace Tests\Feature\Admin;

use App\Models\AdminUser;
use App\Models\OperationLog;
use App\Models\Permission;
use App\Models\Role;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class RbacAndSuperAdminProtectionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(SystemSettingSeeder::class);
    }

    private function createAdminWithRole(string $username, string $roleCode): array
    {
        $admin = AdminUser::query()->create([
            'username' => $username,
            'name' => $username,
            'password_hash' => Hash::make('InitPass123'),
            'status' => 'active',
            'must_change_password' => false,
        ]);

        $role = Role::query()->where('code', $roleCode)->firstOrFail();
        $admin->roles()->attach($role->id);
        $token = $admin->createToken('test', ['admin'])->plainTextToken;

        return [$admin, $token];
    }

    public function test_super_admin_crud_and_last_super_admin_40909_protection(): void
    {
        [$super, $superToken] = $this->createAdminWithRole('super1', 'super_admin');
        $specimenRole = Role::query()->where('code', 'specimen_admin')->firstOrFail();

        // List roles -> 5 fixed roles
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->getJson('/api/v1/admin/roles')
            ->assertStatus(200)
            ->assertJsonPath('code', 200)
            ->assertJsonCount(5, 'data.items');

        // List permissions -> 79 permissions
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->getJson('/api/v1/admin/permissions')
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        // Cannot disable the ONLY active super_admin -> 40909
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->patchJson("/api/v1/admin/admin-users/{$super->id}/status", [
                'status' => 'disabled',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 40909);

        // Cannot remove super_admin role from the ONLY active super_admin -> 40909
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->putJson("/api/v1/admin/admin-users/{$super->id}/roles", [
                'role_ids' => [$specimenRole->id],
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 40909);

        // Create a specimen admin -> 200
        $createRes = $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->postJson('/api/v1/admin/admin-users', [
                'username' => 'spec_mgr',
                'name' => '标本管理员',
                'password' => 'SpecPass123',
                'role_ids' => [$specimenRole->id],
            ]);

        $createRes->assertStatus(200)
            ->assertJsonPath('code', 200)
            ->assertJsonPath('data.username', 'spec_mgr')
            ->assertJsonPath('data.must_change_password', true);

        $createdId = $createRes->json('data.id');

        // Duplicate username -> 40901
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->postJson('/api/v1/admin/admin-users', [
                'username' => 'spec_mgr',
                'name' => '重复账号',
                'password' => 'SpecPass123',
                'role_ids' => [$specimenRole->id],
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 40901);

        // Reset password revokes target tokens and sets must_change_password = true
        $targetAdmin = AdminUser::query()->findOrFail($createdId);
        $targetAdmin->update(['must_change_password' => false]);
        $targetToken = $targetAdmin->createToken('target-session', ['admin'])->plainTextToken;

        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->postJson("/api/v1/admin/admin-users/{$createdId}/reset-password", [
                'initial_password' => 'ResetPass999',
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);

        $targetAdmin->refresh();
        $this->assertTrue($targetAdmin->must_change_password);
        $this->assertTrue(Hash::check('ResetPass999', $targetAdmin->password_hash));

        // Target's old token is revoked
        $this->withHeader('Authorization', 'Bearer '.$targetToken)
            ->getJson('/api/v1/admin/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('code', 40101);

        // Verify no password leaked into operation_logs
        $logs = OperationLog::query()->get();
        $this->assertGreaterThan(0, $logs->count());
        foreach ($logs as $log) {
            $serialized = json_encode($log->detail);
            $this->assertStringNotContainsString('SpecPass123', (string) $serialized);
            $this->assertStringNotContainsString('ResetPass999', (string) $serialized);
        }
    }

    public function test_non_super_admin_permissions_and_40303_matrix_protection(): void
    {
        [$super, $superToken] = $this->createAdminWithRole('super2', 'super_admin');
        [$specAdmin, $specToken] = $this->createAdminWithRole('spec2', 'specimen_admin');

        $superRole = Role::query()->where('code', 'super_admin')->firstOrFail();
        $specimenRole = Role::query()->where('code', 'specimen_admin')->firstOrFail();

        // specimen_admin lacks admin_user.view -> 40301
        $this->withHeader('Authorization', 'Bearer '.$specToken)
            ->getJson('/api/v1/admin/admin-users')
            ->assertStatus(403)
            ->assertJsonPath('code', 40301);

        // specimen_admin calling super-admin-only A-RBAC-03 -> 40303
        $this->withHeader('Authorization', 'Bearer '.$specToken)
            ->postJson('/api/v1/admin/admin-users', [
                'username' => 'hack_admin',
                'name' => '越权测试',
                'password' => 'HackPass123',
                'role_ids' => [$specimenRole->id],
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 40303);

        // super_admin cannot modify super_admin role permissions -> 40303
        $viewPerm = Permission::query()->where('code', 'dashboard.view')->firstOrFail();
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->putJson("/api/v1/admin/roles/{$superRole->id}/permissions", [
                'permission_ids' => [$viewPerm->id],
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 40303);

        // super_admin cannot grant admin_user.create to specimen_admin -> 40303
        $createAdminPerm = Permission::query()->where('code', 'admin_user.create')->firstOrFail();
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->putJson("/api/v1/admin/roles/{$specimenRole->id}/permissions", [
                'permission_ids' => [$viewPerm->id, $createAdminPerm->id],
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 40303);

        // super_admin CAN update specimen_admin permissions with valid non-super perms
        $this->withHeader('Authorization', 'Bearer '.$superToken)
            ->putJson("/api/v1/admin/roles/{$specimenRole->id}/permissions", [
                'permission_ids' => [$viewPerm->id],
            ])
            ->assertStatus(200)
            ->assertJsonPath('code', 200);
    }
}
