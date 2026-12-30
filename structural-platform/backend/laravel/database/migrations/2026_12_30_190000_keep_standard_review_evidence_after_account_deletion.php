<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Approval evidence must not depend on the reviewer's account still existing. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('standard_review_history', function (Blueprint $table) {
            $table->boolean('reviewed_by_person')->default(false);
            $table->string('reviewer_name')->nullable();
        });
        DB::table('standard_review_history')->whereNotNull('reviewer_id')->update([
            'reviewed_by_person' => true,
            'reviewer_name' => DB::raw('(select name from users where users.id = standard_review_history.reviewer_id)'),
        ]);
        // Rows whose reviewer was already deleted. Only the source import writes events without
        // a reviewer, always with one of these notes, so any other row was a person's action.
        // This also restores approvals lost to an earlier account deletion; the approval check
        // still requires the recorded content hash to match.
        DB::table('standard_review_history')->whereNull('reviewer_id')
            ->where(fn ($query) => $query->whereNull('notes')->orWhereNotIn('notes', [
                'Imported source review draft. Records remain unapproved.',
                'Imported source-transcribed content; independent review is still required.',
            ]))->update(['reviewed_by_person' => true]);
    }

    public function down(): void
    {
        Schema::table('standard_review_history', fn (Blueprint $table) => $table->dropColumn(['reviewed_by_person', 'reviewer_name']));
    }
};
