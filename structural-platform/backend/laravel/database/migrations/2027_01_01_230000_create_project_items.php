<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Existing projects keep every value; the five catalogue choices become optional for new ones. */
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            foreach (['project_type', 'standard', 'material', 'unit', 'module'] as $column) {
                $table->string($column, 64)->nullable()->change();
            }
        });
        Schema::table('projects', function (Blueprint $table) {
            $table->json('data')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->softDeletes();
        });
        Schema::create('project_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 32);
            $table->string('name', 160);
            $table->string('status', 32)->default('draft');
            $table->unsignedInteger('position')->default(0);
            $table->json('data')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
            $table->softDeletes();
            $table->index(['project_id', 'position']);
        });
        Schema::create('project_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_item_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 32);
            $table->string('subject', 160);
            $table->json('changes')->nullable();
            $table->timestamp('created_at')->index();
        });
    }

    /** The catalogue columns stay optional: projects made without them could not be kept otherwise. */
    public function down(): void
    {
        Schema::dropIfExists('project_changes');
        Schema::dropIfExists('project_items');
        Schema::table('projects', fn (Blueprint $table) => $table->dropColumn(['data', 'version', 'deleted_at']));
    }
};
