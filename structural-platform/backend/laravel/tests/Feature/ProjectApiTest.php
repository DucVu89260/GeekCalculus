<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProjectApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs($this->owner = User::factory()->create(['role' => 'user']));
    }

    private function project(string $name = 'Nhà xưởng'): array
    {
        return $this->postJson('/api/v1/projects', ['name' => $name])->assertCreated()->json('data');
    }

    private function item(int $project, string $kind = 'steel'): array
    {
        return $this->postJson("/api/v1/projects/$project/items", ['name' => 'Nhà chính', 'kind' => $kind])->assertCreated()->json('data.items.0');
    }

    public function test_project_and_item_data_are_stored_and_logged(): void
    {
        $id = $this->project()['id'];
        $this->patchJson("/api/v1/projects/$id", ['version' => 1, 'data' => ['lat' => 10.5, 'client' => '', 'wind_terrain' => 'B', 'ec3' => false]])
            ->assertOk()->assertJsonPath('data.version', 2)->assertJsonPath('data.data', ['lat' => 10.5, 'wind_terrain' => 'B', 'ec3' => false]);
        $item = $this->item($id)['id'];
        $lines = [['name' => 'Tôn', 'zone' => '', 'by' => 'q', 'q' => 0.05, 't' => null, 'gamma' => null, 'source' => '']];
        $this->patchJson("/api/v1/projects/$id/items/$item", ['version' => 1, 'status' => 'design', 'data' => ['roof' => 'gable', 'D_lines' => $lines]])
            ->assertOk()->assertJsonPath('data.items.0.status', 'design')->assertJsonPath('data.items.0.data.D_lines.0.q', 0.05);
        $log = $this->getJson("/api/v1/projects/$id/changes")->assertOk()->json('data');
        $this->assertSame(['updated', 'created', 'updated', 'created'], array_column($log, 'action'));
        $this->assertSame([null, 'gable'], $log[0]['changes']['roof']);
        $this->assertSame($this->owner->name, $log[0]['user_name']);
        $this->getJson('/api/v1/projects')->assertJsonPath('data.0.item_count', 1);
    }

    public function test_edits_made_one_after_the_other_are_one_log_entry(): void
    {
        $id = $this->postJson('/api/v1/projects', ['name' => 'P'])->json('data.id');
        foreach (['A', 'AB', 'ABC'] as $i => $code) {
            $this->patchJson("/api/v1/projects/$id", ['version' => $i + 1, 'data' => ['code' => $code]])->assertOk()->assertJsonPath('data.version', $i + 2);
        }
        $log = $this->getJson("/api/v1/projects/$id/changes")->json('data');
        $this->assertSame(['updated', 'created'], array_column($log, 'action'));
        $this->assertSame([null, 'ABC'], $log[0]['changes']['code']);
        $this->patchJson("/api/v1/projects/$id", ['version' => 4, 'data' => []])->assertOk();
        $this->assertSame(['created'], array_column($this->getJson("/api/v1/projects/$id/changes")->json('data'), 'action'));
        $this->patchJson("/api/v1/projects/$id", ['version' => 5, 'name' => 'Q'])->assertOk();
        $this->travel(11)->minutes();
        $this->patchJson("/api/v1/projects/$id", ['version' => 6, 'name' => 'R'])->assertOk();
        $this->assertSame(['updated', 'updated', 'created'], array_column($this->getJson("/api/v1/projects/$id/changes")->json('data'), 'action'));
    }

    public function test_bad_data_is_refused_and_nothing_is_written(): void
    {
        $id = $this->project()['id'];
        $bad = ['lat' => 91, 'lng' => '106', 'method' => 'X', 'nope' => 1, 'map_url' => 'https://www.google.com.evil.example/maps', 'mat_bolt' => "a\n"];
        $errors = $this->patchJson("/api/v1/projects/$id", ['version' => 1, 'data' => $bad])->assertUnprocessable()->json('errors');
        $this->assertSame('range', $errors['data.lat'][0]);
        $this->assertEqualsCanonicalizing(['data.lat', 'data.lng', 'data.method', 'data.nope', 'data.map_url'], array_values(array_diff(array_keys($errors), ['data.mat_bolt'])));
        $item = $this->item($id)['id'];
        foreach ([['D_lines' => [['by' => 'q', 'q' => -1]]], ['D_lines' => [['by' => 'x']]], ['spans' => 1.5], ['D_lines' => [['by' => 'q', 'other' => 1]]]] as $data) {
            $this->patchJson("/api/v1/projects/$id/items/$item", ['version' => 1, 'data' => $data])->assertUnprocessable();
        }
        $this->getJson("/api/v1/projects/$id")->assertJsonPath('data.version', 1)->assertJsonPath('data.items.0.version', 1);
        $this->postJson("/api/v1/projects/$id/items", ['name' => 'x', 'kind' => 'wood'])->assertUnprocessable();
    }

    public function test_an_older_version_does_not_overwrite_a_newer_save(): void
    {
        $id = $this->project()['id'];
        $this->patchJson("/api/v1/projects/$id", ['version' => 1, 'data' => ['code' => 'A']])->assertOk();
        $this->patchJson("/api/v1/projects/$id", ['version' => 1, 'data' => ['code' => 'B']])->assertStatus(409);
        $this->patchJson("/api/v1/projects/$id", ['version' => 2, 'data' => ['code' => 'A']])->assertOk()->assertJsonPath('data.version', 2);
    }

    public function test_other_users_cannot_reach_a_project(): void
    {
        $id = $this->project()['id'];
        $item = $this->item($id)['id'];
        $own = $this->actingAs(User::factory()->create(['role' => 'user']))->project('Khác')['id'];
        $this->getJson('/api/v1/projects')->assertJsonCount(1, 'data');
        foreach ([['GET', "/$id"], ['GET', "/$id/changes"], ['GET', "/$id/export"], ['PATCH', "/$id"], ['DELETE', "/$id"], ['POST', "/$id/items"], ['PATCH', "/$id/items/$item"], ['DELETE', "/$id/items/$item"],
            ['PATCH', "/$own/items/$item"], ['DELETE', "/$own/items/$item"]] as [$method, $path]) {
            $this->json($method, "/api/v1/projects$path", ['version' => 1, 'name' => 'x', 'kind' => 'steel'])->assertNotFound();
        }
        $this->actingAs(User::factory()->create(['role' => 'admin']))->getJson("/api/v1/projects/$id")->assertOk();
    }

    public function test_guests_are_refused(): void
    {
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/projects')->assertUnauthorized();
        $this->postJson('/api/v1/projects', ['name' => 'x'])->assertUnauthorized();
    }

    public function test_export_and_import_make_an_equal_new_project(): void
    {
        $id = $this->project()['id'];
        $item = $this->item($id)['id'];
        $this->patchJson("/api/v1/projects/$id/items/$item", ['version' => 1, 'data' => ['W' => 30, 'roof' => 'flat']])->assertOk();
        $this->postJson("/api/v1/projects/$id/items", ['name' => 'Bể', 'kind' => 'rc'])->assertCreated();
        $file = $this->getJson("/api/v1/projects/$id/export")->assertOk()->json('data');
        $this->assertStringNotContainsString($this->owner->email, json_encode($file));
        $copy = $this->postJson('/api/v1/projects/import', $file)->assertCreated()->json('data.id');
        $this->assertNotSame($id, $copy);
        $this->assertSame($file, $this->getJson("/api/v1/projects/$copy/export")->json('data'));
        $count = DB::table('projects')->count();
        $file['items'][0]['data']['W'] = -1;
        $this->postJson('/api/v1/projects/import', $file)->assertUnprocessable()->assertJsonValidationErrors('items.0.data.W');
        $this->assertSame($count, DB::table('projects')->count());
    }

    public function test_deleting_hides_the_rows_but_keeps_them(): void
    {
        $id = $this->project()['id'];
        $item = $this->item($id)['id'];
        $this->deleteJson("/api/v1/projects/$id/items/$item")->assertOk()->assertJsonCount(0, 'data.items');
        $this->deleteJson("/api/v1/projects/$id")->assertOk();
        $this->getJson("/api/v1/projects/$id")->assertNotFound();
        $this->getJson('/api/v1/projects')->assertJsonCount(0, 'data');
        $this->getJson('/api/projects')->assertJsonCount(0, 'data');
        $this->assertDatabaseCount('projects', 1);
        $this->assertDatabaseCount('project_items', 1);
    }

    public function test_a_project_made_before_this_version_opens(): void
    {
        $id = DB::table('projects')->insertGetId(['name' => 'Cũ', 'status' => 'draft', 'user_id' => $this->owner->id, 'created_at' => now(), 'updated_at' => now()]);
        $this->getJson("/api/v1/projects/$id")->assertOk()->assertJsonPath('data.version', 1)->assertJsonPath('data.items', []);
        $this->getJson('/api/projects')->assertOk()->assertJsonPath('data.0.module', null);
    }
}
