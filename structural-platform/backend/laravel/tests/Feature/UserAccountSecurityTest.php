<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class UserAccountSecurityTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'old-password-123';

    private function user(string $email, string $role = 'admin'): User
    {
        return User::factory()->create(['email' => $email, 'role' => $role, 'password' => self::PASSWORD]);
    }

    private function login(string $email, string $password = self::PASSWORD)
    {
        return $this->postJson('/api/auth/login', ['email' => $email, 'password' => $password]);
    }

    /** The next request must read the user from the session again, as a real request does. */
    private function forgetUser(): void
    {
        $this->app['auth']->forgetGuards();
    }

    public function test_another_admin_can_be_demoted_and_deleted(): void
    {
        $admin = $this->user('a@example.com');
        $other = $this->user('b@example.com');
        $third = $this->user('c@example.com');
        $this->actingAs($admin);
        $this->patchJson('/api/admin/users/'.$other->id, ['name' => 'B', 'email' => $other->email, 'role' => 'user'])->assertOk();
        $this->assertSame('user', $other->fresh()->role);
        $this->deleteJson('/api/admin/users/'.$third->id)->assertOk();
        $this->assertNull($third->fresh());
    }

    public function test_password_reset_ends_existing_sessions(): void
    {
        $user = $this->user('a@example.com');
        // Reset straight after login, before the session makes any other request.
        $this->login('a@example.com')->assertOk();
        $user->update(['password' => 'new-password-456']);
        $this->forgetUser();
        $this->getJson('/api/admin/users')->assertUnauthorized();
        $this->forgetUser();
        $this->login('a@example.com')->assertStatus(422);
        $this->login('a@example.com', 'new-password-456')->assertOk();
        $this->forgetUser();
        $this->getJson('/api/admin/users')->assertOk();
    }

    public function test_session_restore_rejects_a_session_from_before_the_reset(): void
    {
        $user = $this->user('a@example.com');
        $this->login('a@example.com')->assertOk();
        $user->update(['password' => 'new-password-456']);
        $this->forgetUser();
        $this->getJson('/api/auth/me')->assertUnauthorized();
        $this->forgetUser();
        $this->getJson('/api/auth/me')->assertOk()->assertJsonPath('data', null);
    }

    public function test_changing_ones_own_password_keeps_the_current_session(): void
    {
        $user = $this->user('a@example.com');
        $this->login('a@example.com')->assertOk();
        $this->forgetUser();
        $this->patchJson('/api/admin/users/'.$user->id, ['name' => 'A', 'email' => 'a@example.com', 'role' => 'admin', 'password' => 'new-password-456'])->assertOk();
        $this->forgetUser();
        $this->getJson('/api/admin/users')->assertOk();
    }

    public function test_email_letter_case_is_ignored(): void
    {
        $this->actingAs($this->user('admin@example.com'));
        $data = ['name' => 'Duc', 'email' => 'Duc@Example.com', 'role' => 'user', 'password' => self::PASSWORD];
        $this->postJson('/api/admin/users', $data)->assertCreated()->assertJsonPath('data.email', 'duc@example.com');
        $this->postJson('/api/admin/users', ['email' => 'DUC@example.com'] + $data)->assertStatus(422)->assertJsonValidationErrors('email');
        $this->login('DUC@example.com')->assertOk()->assertJsonPath('data.email', 'duc@example.com');
        $this->login('duc@example.com')->assertOk();
    }

    public function test_migration_lowercases_emails_but_leaves_colliding_accounts_usable(): void
    {
        $ids = [];
        foreach (['Solo@Example.com', 'Twin@example.com', 'twin@example.com'] as $i => $email) {
            $ids[$i] = $this->user("temp$i@example.com", 'user')->id;
            DB::table('users')->where('id', $ids[$i])->update(['email' => $email]);
        }
        (require database_path('migrations/2026_12_30_180000_normalize_user_emails.php'))->up();
        $this->assertSame(['solo@example.com', 'Twin@example.com', 'twin@example.com'], DB::table('users')->orderBy('id')->pluck('email')->all());
        $this->login('Twin@example.com')->assertOk()->assertJsonPath('data.id', $ids[1]);
        $this->login('twin@example.com')->assertOk()->assertJsonPath('data.id', $ids[2]);
    }

    public function test_an_update_without_a_role_keeps_the_current_role(): void
    {
        $this->actingAs($this->user('a@example.com'));
        $other = $this->user('b@example.com', 'user');
        $this->patchJson('/api/admin/users/'.$other->id, ['name' => 'New name'])->assertOk()->assertJsonPath('data.role', 'user');
        $this->assertSame('New name', $other->fresh()->name);
        $this->patchJson('/api/admin/users/'.$other->id, ['role' => null])->assertStatus(422);
        $this->postJson('/api/admin/users', ['name' => 'C', 'email' => 'c@example.com', 'password' => self::PASSWORD])->assertStatus(422);
    }

    public function test_failed_logins_block_only_the_same_account(): void
    {
        $this->user('a@example.com');
        $this->user('b@example.com');
        foreach (range(1, 10) as $_) {
            $this->login('a@example.com', 'wrong-password')->assertStatus(422);
        }
        $this->login('A@example.com')->assertStatus(429);
        $this->login('b@example.com')->assertOk();
    }

    public function test_throttled_routes_do_not_share_one_counter(): void
    {
        $this->actingAs($this->user('a@example.com'));
        foreach (range(1, 20) as $_) {
            $this->getJson('/api/v1/section-types');
        }
        $this->assertNotSame(429, $this->postJson('/api/library/import', [])->status());
    }

    public function test_deleting_a_user_removes_only_their_private_notes(): void
    {
        $this->seed(\Database\Seeders\StandardsSeeder::class);
        $clause = DB::table('standard_clauses')->insertGetId(['edition_id' => DB::table('standard_editions')->value('id'), 'code' => 'T1', 'title' => 'Test', 'kind' => 'normative']);
        $owner = $this->user('a@example.com', 'user');
        $other = $this->user('b@example.com');
        foreach ([$owner, $other] as $user) {
            DB::table('standard_notes')->insert(['clause_id' => $clause, 'user_id' => $user->id, 'kind' => 'personal_note', 'body' => 'Private']);
        }
        $this->actingAs($other)->deleteJson('/api/admin/users/'.$owner->id)->assertOk();
        $this->assertSame([$other->id], DB::table('standard_notes')->pluck('user_id')->all());
        $this->assertDatabaseHas('standard_clauses', ['id' => $clause]);
    }
}
