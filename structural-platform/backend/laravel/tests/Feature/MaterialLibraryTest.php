<?php

namespace Tests\Feature;

use App\Models\Material;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class MaterialLibraryTest extends TestCase
{
    use RefreshDatabase;

    private function seedRows(): array
    {
        return json_decode(file_get_contents(base_path('../../database/seeds/materials.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    private function samples(): array
    {
        return json_decode(file_get_contents(base_path('../../database/seeds/engineering-data.json')), true, 512, JSON_THROW_ON_ERROR)['materials'];
    }

    /** Restore writes a safety backup; keep the test's files out of the real storage folder. */
    private function useTemporaryStorage(): string
    {
        $path = sys_get_temp_dir().'/geek-library-'.bin2hex(random_bytes(6));
        File::ensureDirectoryExists($path);
        $this->beforeApplicationDestroyed(fn () => File::deleteDirectory($path));
        $this->app->useStoragePath($path);

        return $path;
    }

    private function bolt(array $changes = []): array
    {
        return array_replace(['code' => 'test-bolt', 'name_vi' => 'Bu lông thử', 'name_en' => 'Test bolt', 'category' => 'bolt', 'design_code' => 'EN', 'standard' => 'ISO 898-1', 'grade' => '8.8',
            'status' => 'review', 'note_vi' => 'Ghi chú', 'note_en' => 'Note', 'source' => 'Test', 'properties' => ['yield_strength' => 640, 'ultimate_strength' => 800],
            'equivalents' => [['code' => 'vn_bolt_8_8', 'purpose' => 'design', 'basis_vi' => 'Cùng cấp', 'basis_en' => 'Same class']]], $changes);
    }

    public function test_every_seeded_material_passes_the_rules_of_the_admin_page(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::factory()->create(['role' => 'admin']));
        $archive = $this->getJson('/api/library/export')->assertOk()->json('data');
        $this->postJson('/api/library/import', ['mode' => 'overwrite', 'archive' => $archive])->assertOk()->assertJsonPath('data.updated', self::seededMaterials() + 9);
        $after = $this->getJson('/api/library/export')->json('data');
        $this->assertEquals($archive['materials'], $after['materials']);
        foreach ($this->seedRows()['materials'] as $row) {
            $this->assertEquals($row, collect($after['materials'])->firstWhere('code', $row['code']));
        }
    }

    public function test_seeding_replaces_untouched_samples_and_keeps_edited_and_own_records(): void
    {
        // A server that ran the first release: four samples, one of them edited, and a record of its own.
        foreach ($this->samples() as $row) {
            Material::create($row);
        }
        Material::where('code', 'concrete_b25')->first()->update(['name_vi' => 'Bê tông của dự án']);
        $own = Material::create(array_replace($this->samples()[0], ['code' => 'astm_a36', 'name_en' => 'Own A36']));
        $id = Material::where('code', 'steel_s235')->value('id');
        $this->seed(DatabaseSeeder::class);
        $this->assertDatabaseCount('materials', self::seededMaterials());
        $this->assertDatabaseHas('materials', ['id' => $id, 'code' => 'steel_s235', 'standard' => 'EN 10025-2']);
        $this->assertDatabaseHas('materials', ['code' => 'concrete_b25', 'name_vi' => 'Bê tông của dự án', 'standard' => null]);
        $this->assertDatabaseHas('materials', ['id' => $own->id, 'name_en' => 'Own A36']);
        // The version runs once: a later deletion is final.
        Material::where('code', 'steel_s235')->delete();
        $this->seed(DatabaseSeeder::class);
        $this->assertDatabaseMissing('materials', ['code' => 'steel_s235']);
    }

    public function test_a_later_seed_updates_only_rows_that_were_not_edited(): void
    {
        $earlier = json_decode(file_get_contents(base_path('../../database/seeds/materials-superseded.json')), true, 512, JSON_THROW_ON_ERROR);
        $old = collect($earlier['materials'])->keyBy('code');
        Material::create($old['vn_bolt_8_8']);
        Material::create(array_replace($old['vn_bolt_10_9'], ['note_vi' => 'Ghi chú của admin']));
        DB::table('library_seed_state')->insert(['version' => 'materials-2027-01']);
        $this->seed(DatabaseSeeder::class);
        $this->assertSame(332, Material::where('code', 'vn_bolt_8_8')->first()->properties['design_shear_strength']);
        $this->assertSame(400, Material::where('code', 'vn_bolt_10_9')->first()->properties['design_shear_strength']);
        $this->assertDatabaseHas('materials', ['code' => 'vn_s355_t16']);
        // Offered by the earlier seed and missing now: an administrator deleted it.
        $this->assertDatabaseMissing('materials', ['code' => 'rebar_cb500_v']);
    }

    public function test_only_an_administrator_changes_materials(): void
    {
        $this->seed(DatabaseSeeder::class);
        $id = Material::where('code', 'en_bolt_8_8')->value('id');
        $this->getJson('/api/materials')->assertUnauthorized();
        $this->postJson('/api/materials', $this->bolt())->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role' => 'user']));
        $this->getJson('/api/materials')->assertOk()->assertJsonCount(self::seededMaterials(), 'data');
        $this->postJson('/api/materials', $this->bolt())->assertForbidden();
        $this->patchJson('/api/materials/'.$id, $this->bolt())->assertForbidden();
        $this->deleteJson('/api/materials/'.$id)->assertForbidden();
        $this->assertDatabaseCount('materials', self::seededMaterials());
        $this->actingAs(User::factory()->create(['role' => 'admin']));
        $this->postJson('/api/materials', $this->bolt())->assertCreated()->assertJsonPath('data.standard', 'ISO 898-1')
            ->assertJsonPath('data.equivalents.0.code', 'vn_bolt_8_8')->assertJsonMissingPath('data.computed');
        $this->assertDatabaseMissing('catalog_options', ['code' => 'test-bolt']);
    }

    public function test_equivalents_must_exist_and_keep_their_target(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::factory()->create(['role' => 'admin']));
        foreach (['missing' => 'equivalents.0.code', 'test-bolt' => 'equivalents.0.code'] as $code => $error) {
            $this->postJson('/api/materials', $this->bolt(['equivalents' => [['code' => $code, 'purpose' => 'design']]]))->assertUnprocessable()->assertJsonValidationErrors($error);
        }
        $this->postJson('/api/materials', $this->bolt(['equivalents' => [['code' => 'vn_bolt_8_8', 'purpose' => 'other']]]))->assertUnprocessable()->assertJsonValidationErrors('equivalents.0.purpose');
        $this->postJson('/api/materials', $this->bolt(['status' => 'approved']))->assertUnprocessable()->assertJsonValidationErrors('status');
        $target = Material::where('code', 'vn_bolt_8_8')->first();
        $this->deleteJson('/api/materials/'.$target->id)->assertStatus(409);
        $this->patchJson('/api/materials/'.$target->id, ['code' => 'renamed'] + $target->only(['name_vi', 'name_en', 'category', 'properties']))->assertStatus(409);
        // An older client that does not know the new fields keeps them.
        $this->patchJson('/api/materials/'.$target->id, $target->only(['code', 'name_vi', 'name_en', 'category', 'properties']))->assertOk()->assertJsonPath('data.standard', 'TCVN 5575:2024');
        $archive = $this->getJson('/api/library/export')->json('data');
        $archive['materials'] = [$this->bolt(['equivalents' => [['code' => 'missing', 'purpose' => 'design']]])];
        $archive['section_types'] = [];
        $this->postJson('/api/library/import', ['mode' => 'skip', 'archive' => $archive])->assertUnprocessable()->assertJsonValidationErrors('archive.materials');
        $this->assertDatabaseMissing('materials', ['code' => 'test-bolt']);
    }

    public function test_backup_restores_the_library_on_an_empty_server(): void
    {
        $storage = $this->useTemporaryStorage();
        $this->seed(DatabaseSeeder::class);
        Material::where('code', 'astm_a36')->update(['name_en' => 'Edited on the old server']);
        $file = $storage.'/move.json';
        $this->artisan('library:backup', ['file' => $file])->assertSuccessful();
        $this->artisan('library:backup', ['file' => $file])->assertFailed();
        $before = json_decode(File::get($file), true);
        $this->assertSame(['format', 'version', 'exported_at', 'materials', 'section_types', 'sections'], array_keys($before));

        foreach (['materials', 'section_types'] as $table) {
            DB::table($table)->delete();
        }
        $this->artisan('library:restore', ['file' => $file])->assertSuccessful();
        $this->artisan('library:backup', ['file' => $storage.'/after.json'])->assertSuccessful();
        $after = json_decode(File::get($storage.'/after.json'), true);
        unset($before['exported_at'], $after['exported_at']);
        $this->assertEquals($before, $after);
        $this->assertCount(1, File::files($storage.'/app/private/library-backups'));
    }

    public function test_restore_keeps_records_unless_told_to_overwrite_and_rejects_bad_files(): void
    {
        $storage = $this->useTemporaryStorage();
        $this->seed(DatabaseSeeder::class);
        $file = $storage.'/move.json';
        $this->artisan('library:backup', ['file' => $file])->assertSuccessful();
        Material::where('code', 'astm_a36')->update(['name_en' => 'Newer value']);
        $this->artisan('library:restore', ['file' => $file])->assertSuccessful();
        $this->assertDatabaseHas('materials', ['code' => 'astm_a36', 'name_en' => 'Newer value']);
        $this->artisan('library:restore', ['file' => $file, '--overwrite' => true])->assertSuccessful();
        $this->assertDatabaseHas('materials', ['code' => 'astm_a36', 'name_en' => 'ASTM A36']);
        File::put($storage.'/bad.json', '{broken');
        $this->artisan('library:restore', ['file' => $storage.'/bad.json'])->assertFailed();
        File::put($storage.'/other.json', '{"format":"other"}');
        $this->artisan('library:restore', ['file' => $storage.'/other.json'])->assertFailed();
        $this->assertDatabaseCount('materials', self::seededMaterials());
    }
}
