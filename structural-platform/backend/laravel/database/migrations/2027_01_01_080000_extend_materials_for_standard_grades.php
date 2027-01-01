<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            $table->string('standard', 120)->nullable();
            $table->string('grade', 120)->nullable();
            // How the values were checked; null for records entered without a statement.
            $table->string('status', 16)->nullable();
            $table->text('note_vi')->nullable();
            $table->text('note_en')->nullable();
            // [{code, purpose, basis_vi, basis_en}], by stable material code so that it survives a move between servers.
            $table->json('equivalents')->nullable();
            $table->index('category');
        });
    }

    public function down(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            $table->dropIndex(['category']);
            $table->dropColumn(['standard', 'grade', 'status', 'note_vi', 'note_en', 'equivalents']);
        });
    }
};
