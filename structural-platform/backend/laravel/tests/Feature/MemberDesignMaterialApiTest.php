<?php

namespace Tests\Feature;

use App\Models\Material;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MemberDesignMaterialApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_unauthenticated_material_lookup_is_not_public(): void
    {
        $this->getJson('/api/v1/member-design/materials')->assertUnauthorized();
        $this->getJson('/api/v1/member-design/materials/1')->assertUnauthorized();
    }

    public function test_regular_user_can_resolve_only_structural_steel_with_exact_db_properties(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'user']));
        $material = Material::where('category', 'steel')->firstOrFail();
        $response = $this->getJson('/api/v1/member-design/materials/'.$material->id)->assertOk()
            ->assertJsonPath('data.code', $material->code)
            ->assertJsonPath('data.material.fy_mpa', (float) $material->properties['yield_strength'])
            ->assertJsonPath('data.material.fu_mpa', (float) $material->properties['ultimate_strength'])
            ->assertJsonPath('data.material.e_mpa', (float) $material->properties['elastic_modulus'])
            ->assertJsonPath('data.member.g_mpa',
                (float) $material->properties['elastic_modulus'] / (2 * (1 + (float) $material->properties['poisson_ratio'])))
            ->assertJsonPath('data.source_kind', 'MATERIAL_LIBRARY_DB')
            ->assertJsonPath('data.review_required', true);

        $this->assertEquals(64, strlen($response->json('data.material_checksum')));
        $list = $this->getJson('/api/v1/member-design/materials')->assertOk();
        foreach ($list->json('data') as $row) {
            $this->assertSame('steel', $row['category']);
            $this->assertArrayHasKey('material_checksum', $row);
        }
        $nonSteel = Material::where('category', '!=', 'steel')->firstOrFail();
        $this->getJson('/api/v1/member-design/materials/'.$nonSteel->id)
            ->assertUnprocessable()->assertJsonValidationErrors('material_id');
    }

    public function test_db_updates_change_material_checksum_without_guessing_standard_steel_modulus(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'user']));
        $material = Material::where('category', 'steel')->firstOrFail();
        $first = $this->getJson('/api/v1/member-design/materials/'.$material->id)->assertOk()->json('data');
        $properties = $material->properties;
        $properties['elastic_modulus'] = 210000;
        $properties['poisson_ratio'] = .3;
        $properties['yield_strength'] = 275;
        $properties['ultimate_strength'] = 430;
        $material->properties = $properties;
        $material->source = 'Verified test grade';
        $material->save();
        $second = $this->getJson('/api/v1/member-design/materials/'.$material->id)->assertOk()->json('data');
        $this->assertEquals(275, $second['material']['fy_mpa']);
        $this->assertEquals(430, $second['material']['fu_mpa']);
        $this->assertEquals(210000, $second['material']['e_mpa']);
        $this->assertEquals(210000 / 2.6, $second['member']['g_mpa']);
        $this->assertNotEquals($first['material_checksum'], $second['material_checksum']);
        $this->assertFalse($second['review_required']);
    }

    public function test_invalid_db_values_fail_closed_and_do_not_emit_zero_strength(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'user']));
        $material = Material::where('category', 'steel')->firstOrFail();
        $properties = $material->properties;
        $properties['ultimate_strength'] = $properties['yield_strength'] - 1;
        $material->properties = $properties;
        $material->save();
        $this->getJson('/api/v1/member-design/materials/'.$material->id)
            ->assertUnprocessable()->assertJsonValidationErrors('material_id');
    }
}
