<?php

namespace Database\Seeders;

use App\Models\User;
use App\Rules\PasswordByteLimit;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Validator;

/**
 * Creates the administrator configured in the private .env file when it is missing.
 * Existing accounts are never changed, so a password changed in the app is kept.
 */
class BootstrapAdminSeeder extends Seeder
{
    public function run(): void
    {
        $data = [
            'email' => User::normalizeEmail((string) config('auth.bootstrap_admin.email')),
            'name' => trim((string) config('auth.bootstrap_admin.name')) ?: 'Administrator',
            'password' => (string) config('auth.bootstrap_admin.password'),
        ];
        if ($data['email'] === '' && $data['password'] === '') {
            return;
        }

        $existing = User::whereRaw('lower(email) = ?', [$data['email']])->first();
        if ($existing) {
            if ($existing->role !== 'admin') {
                $this->command?->warn('BOOTSTRAP_ADMIN_EMAIL already belongs to a non-admin account; it was not changed.');
            }

            return;
        }

        $validator = Validator::make($data, [
            'email' => 'required|email|max:255',
            'name' => 'required|string|max:160',
            'password' => ['required', 'string', 'min:12', 'max:72', new PasswordByteLimit],
        ]);
        if ($validator->fails()) {
            // A bad value must not stop the backend from starting. Never print the password.
            $this->command?->warn('Bootstrap administrator was not created: '.implode(' ', $validator->errors()->all()));

            return;
        }

        User::create($validator->validated() + ['role' => 'admin']);
        $this->command?->info('Bootstrap administrator created.');
    }
}
