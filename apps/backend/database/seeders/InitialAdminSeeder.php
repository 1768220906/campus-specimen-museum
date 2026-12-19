<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;

class InitialAdminSeeder extends Seeder
{
    /**
     * Seed the initial super administrator from environment-backed configuration.
     */
    public function run(): void
    {
        $username = trim((string) config('museum.initial_admin.username', ''));
        $password = (string) config('museum.initial_admin.password', '');
        $name = trim((string) config('museum.initial_admin.name', ''));

        if ($username === '' || $password === '') {
            $message = 'InitialAdminSeeder skipped: INIT_ADMIN_USERNAME and INIT_ADMIN_PASSWORD must both be configured.';

            Log::warning($message);
            $this->command?->warn($message);

            return;
        }

        if ($name === '') {
            $name = '系统超级管理员';
        }

        $now = now();

        DB::transaction(function () use ($username, $password, $name, $now): void {
            DB::table('admin_users')->updateOrInsert(
                ['username' => $username],
                [
                    'name' => $name,
                    'password_hash' => Hash::make($password),
                    'status' => 'active',
                    'must_change_password' => true,
                    'updated_at' => $now,
                ]
            );

            $adminId = DB::table('admin_users')
                ->where('username', $username)
                ->value('id');

            $roleId = DB::table('roles')
                ->where('code', 'super_admin')
                ->value('id');

            if ($adminId === null || $roleId === null) {
                throw new \RuntimeException('InitialAdminSeeder requires the super_admin role and the seeded admin user.');
            }

            DB::table('admin_user_roles')->insertOrIgnore([
                'admin_user_id' => $adminId,
                'role_id' => $roleId,
                'created_at' => $now,
            ]);
        });
    }
}
