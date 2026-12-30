<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Rules\PasswordByteLimit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class UserAdminController extends Controller
{
    public function index()
    {
        return response()->json(['data' => User::orderBy('id')->get()]);
    }

    public function store(Request $r)
    {
        return $this->save($r, new User);
    }

    public function update(Request $r, User $user)
    {
        return $this->save($r, $user);
    }

    /** PostgreSQL rejects FOR UPDATE with count(*), so lock the rows and count them here. */
    private function lockedAdminCount(): int
    {
        return User::where('role', 'admin')->orderBy('id')->lockForUpdate()->pluck('id')->count();
    }

    private function save(Request $r, User $user)
    {
        if (is_string($r->input('email'))) {
            $r->merge(['email' => User::normalizeEmail($r->input('email'))]);
        }
        // Updates may send only the changed fields, so an outdated list cannot restore an old role.
        $presence = $user->exists ? 'sometimes' : 'required';
        $data = $r->validate([
            'name' => [$presence, 'required', 'string', 'max:160', 'regex:/\S/u'],
            'email' => [$presence, 'required', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
            'role' => [$presence, 'required', Rule::in(['admin', 'user'])],
            'password' => [$presence, 'string', 'min:12', 'max:72', new PasswordByteLimit],
        ]);

        return DB::transaction(function () use ($r, $user, $data) {
            if ($user->exists && $user->role === 'admin' && ($data['role'] ?? 'admin') !== 'admin') {
                abort_if($r->user()->id === $user->id, 409, 'You cannot demote your own account.');
                abort_if($this->lockedAdminCount() <= 1, 409, 'The last administrator must remain.');
            }
            $user->fill($data);
            $user->save();
            if ($r->user()->is($user)) {
                // Keep this session valid after changing one's own password; other sessions end.
                Auth::setUser($user);
            }

            return response()->json(['data' => $user], $user->wasRecentlyCreated ? 201 : 200);
        });
    }

    public function destroy(Request $r, User $user)
    {
        return DB::transaction(function () use ($r, $user) {
            abort_if($r->user()->id === $user->id, 409, 'You cannot delete your own account.');
            abort_if($user->role === 'admin' && $this->lockedAdminCount() <= 1, 409, 'The last administrator must remain.');
            $user->delete();

            return response()->json(['data' => null]);
        });
    }
}
