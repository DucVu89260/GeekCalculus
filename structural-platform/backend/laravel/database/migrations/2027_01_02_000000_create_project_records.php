<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Results kept with an item: wind, SAP2000 reads, calculations and issued reports. Each save adds a revision; none is overwritten. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind', 16);
            $table->string('slot', 80);
            $table->unsignedInteger('revision');
            $table->string('module', 80);
            $table->string('title', 200);
            $table->json('meta');
            $table->longText('payload');
            $table->timestamp('created_at');
            $table->softDeletes();
            $table->unique(['project_item_id', 'kind', 'slot', 'revision']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_records');
    }
};
