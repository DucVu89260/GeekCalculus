<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

return new class extends Migration
{
    public function up(): void
    {
        $groups = DB::table('users')->orderBy('id')->get(['id', 'email'])
            ->groupBy(fn ($user) => mb_strtolower(trim($user->email)));
        foreach ($groups as $email => $users) {
            if ($users->count() > 1) {
                // Never merge or drop accounts automatically; an administrator must choose.
                Log::warning('User accounts differ only by email case and were left unchanged.', ['ids' => $users->pluck('id')->all()]);

                continue;
            }
            if ($users[0]->email !== (string) $email) {
                DB::table('users')->where('id', $users[0]->id)->update(['email' => $email]);
            }
        }
    }

    public function down(): void
    {
        // The original letter case is not kept, and lowercase addresses stay valid.
    }
};
