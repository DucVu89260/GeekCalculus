<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\BootstrapAdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BootstrapAdminTest extends TestCase
{
    use RefreshDatabase;

    private function bootstrap(?string $email, ?string $password): void
    {
        config(['auth.bootstrap_admin' => ['email' => $email, 'name' => null, 'password' => $password]]);
        $this->seed(BootstrapAdminSeeder::class);
    }

    public function test_nothing_is_created_without_configuration(): void
    {
        $this->bootstrap(null, null);
        $this->assertDatabaseCount('users', 0);
    }

    public function test_configured_admin_is_created_once_and_can_sign_in(): void
    {
        $this->bootstrap('Owner@Example.com', 'first-password-1');
        $this->bootstrap('Owner@Example.com', 'first-password-1');
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseHas('users', ['email' => 'owner@example.com', 'role' => 'admin']);
        $this->postJson('/api/auth/login', ['email' => 'owner@example.com', 'password' => 'first-password-1'])->assertOk();
        $this->getJson('/api/admin/users')->assertOk();
    }

    public function test_existing_accounts_keep_their_role_and_password(): void
    {
        $user = User::factory()->create(['email' => 'Owner@example.com', 'role' => 'user', 'password' => 'changed-in-app-1']);
        $hash = $user->fresh()->password;
        $this->bootstrap('owner@example.com', 'first-password-1');
        $this->assertDatabaseCount('users', 1);
        $this->assertSame('user', $user->fresh()->role);
        $this->assertSame($hash, $user->fresh()->password);
    }

    public function test_weak_or_missing_password_creates_nothing(): void
    {
        $this->bootstrap('owner@example.com', 'short');
        $this->bootstrap('owner@example.com', null);
        $this->bootstrap('owner,example.com', 'first-password-1');
        $this->assertDatabaseCount('users', 0);
    }
}
