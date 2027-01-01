<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProjectRecordApiTest extends TestCase
{
    use RefreshDatabase;

    private int $project;

    private string $url;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs(User::factory()->create(['role' => 'user']));
        $this->project = $this->postJson('/api/v1/projects', ['name' => 'P'])->json('data.id');
        $this->url = $this->newItem('steel');
    }

    private function newItem(string $kind): string
    {
        $items = $this->postJson("/api/v1/projects/$this->project/items", ['name' => $kind, 'kind' => $kind])->assertCreated()->json('data.items');

        return "/api/v1/projects/$this->project/items/".end($items)['id'].'/records';
    }

    private static function record(array $change = []): array
    {
        return $change + ['kind' => 'wind', 'slot' => 'mwfrs', 'module' => 'loads/wind/low-rise-envelope', 'title' => 'Gió MWFRS', 'meta' => ['basis' => ['V' => 45.0]], 'payload' => ['form' => (object) [], 'rows' => []]];
    }

    public function test_every_save_is_a_new_revision_and_keeps_the_json(): void
    {
        $this->postJson($this->url, self::record())->assertCreated()->assertJsonPath('data.0.revision', 1);
        $rows = $this->postJson($this->url, self::record(['title' => 'Lần 2']))->assertCreated()->json('data');
        $this->assertSame([2, 1], array_column($rows, 'revision'));
        $this->assertArrayNotHasKey('payload', $rows[0]);
        $body = $this->getJson("$this->url/{$rows[1]['id']}")->assertOk()->assertJsonPath('data.title', 'Gió MWFRS')->getContent();
        $this->assertStringContainsString('"payload":{"form":{},"rows":[]}', $body);
        $this->deleteJson("$this->url/{$rows[0]['id']}")->assertOk()->assertJsonCount(1, 'data');
        $this->postJson($this->url, self::record())->assertJsonPath('data.0.revision', 3);
        $this->assertSame(['stored', 'removed', 'stored', 'stored'], array_slice(array_column($this->getJson("/api/v1/projects/$this->project/changes")->json('data'), 'action'), 0, 4));
    }

    public function test_bad_records_are_refused(): void
    {
        foreach ([['kind' => 'x'], ['slot' => '../a'], ['slot' => "a\n"], ['module' => 'https://x'], ['title' => ' '], ['payload' => [1]], ['meta' => 'x'], ['title' => str_repeat('a', 201)]] as $change) {
            $this->postJson($this->url, self::record($change))->assertUnprocessable();
        }
        $this->postJson($this->url, self::record(['meta' => ['a' => str_repeat('x', 40000)]]))->assertStatus(413);
        $this->postJson($this->newItem('rc'), self::record())->assertUnprocessable();
        $this->getJson($this->url)->assertJsonCount(0, 'data');
    }

    public function test_an_issued_report_cannot_be_deleted(): void
    {
        $id = $this->postJson($this->url, self::record(['kind' => 'report', 'slot' => 'item']))->json('data.0.id');
        $this->deleteJson("$this->url/$id")->assertUnprocessable();
        $this->getJson("$this->url/$id")->assertOk();
    }

    public function test_other_users_and_other_items_cannot_reach_a_record(): void
    {
        $id = $this->postJson($this->url, self::record())->json('data.0.id');
        $this->getJson($this->newItem('steel')."/$id")->assertNotFound();
        $this->actingAs(User::factory()->create(['role' => 'user']));
        $this->getJson($this->url)->assertNotFound();
        $this->getJson("$this->url/$id")->assertNotFound();
        $this->postJson($this->url, self::record())->assertNotFound();
        $this->deleteJson("$this->url/$id")->assertNotFound();
    }

    public function test_a_project_file_carries_the_newest_revisions(): void
    {
        $this->postJson($this->url, self::record(['title' => 'Cũ']));
        $this->postJson($this->url, self::record(['title' => 'Mới']));
        $this->postJson($this->url, self::record(['slot' => 'cladding-roof']));
        $file = json_decode($this->getJson("/api/v1/projects/$this->project/export")->assertOk()->getContent())->data;
        $this->assertCount(2, $file->items[0]->records);
        $made = $this->call('POST', '/api/v1/projects/import', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], json_encode($file))->assertCreated()->json('data');
        $url = "/api/v1/projects/{$made['id']}/items/{$made['items'][0]['id']}/records";
        $rows = $this->getJson($url)->assertJsonCount(2, 'data')->json('data');
        $this->assertSame([1, 1], array_column($rows, 'revision'));
        $this->assertSame('Mới', $rows[1]['title']);
        $this->assertStringContainsString('"payload":{"form":{},"rows":[]}', $this->getJson("$url/{$rows[1]['id']}")->getContent());
        $file->items[0]->records[0]->kind = 'x';
        $this->call('POST', '/api/v1/projects/import', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], json_encode($file))->assertUnprocessable();
    }
}
