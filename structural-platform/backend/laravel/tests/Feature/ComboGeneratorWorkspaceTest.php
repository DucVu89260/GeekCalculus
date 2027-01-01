<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ComboGeneratorWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    private function workspace(): array
    {
        return [
            'schemaVersion' => '1.1.0',
            'loadCases' => [
                ['name' => 'D', 'csiPatternType' => 'Dead', 'loadCaseName' => 'D', 'selfWtMult' => 1],
                ['name' => 'LR', 'csiPatternType' => 'Rooflive', 'loadCaseName' => 'LR', 'selfWtMult' => 0],
            ],
            'combinations' => [
                ['id' => 'GC-COMBO-0001', 'name' => '1.2D+0.5LR', 'type' => 'LinearAdditive',
                    'terms' => [['loadCaseName' => 'D', 'factor' => 1.2], ['loadCaseName' => 'LR', 'factor' => 0.5]]],
            ],
            'comboTemplates' => [],
            'seismicParameters' => [['id' => 'rho', 'name' => 'ρ', 'value' => 1]],
        ];
    }

    public function test_authenticated_user_can_save_and_load_combo_workspace(): void
    {
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/v1/combo-generator/workspace')->assertOk()->assertJsonPath('data', null);
        $this->putJson('/api/v1/combo-generator/workspace', ['payload' => $this->workspace()])
            ->assertOk()->assertJsonPath('data.combinations', 1);
        $this->getJson('/api/v1/combo-generator/workspace')
            ->assertOk()->assertJsonPath('data.combinations.0.name', '1.2D+0.5LR')
            ->assertJsonPath('data.seismicParameters.0.name', 'ρ');
        $this->assertDatabaseCount('combo_generator_workspaces', 1);
    }

    public function test_materials_sections_and_settings_are_kept(): void
    {
        $this->actingAs(User::factory()->create());
        $data = ['schemaVersion' => '2.0.0',
            'materials' => [['name' => 'Q355B-t16', 'type' => 'Steel', 'Fy' => 355, 'Fu' => 470]],
            'sections' => [['name' => 'I400x200x8x12', 'shape' => 'I', 'material' => 'Q355B-t16', 'dims' => ['h' => 400, 'b' => 200, 'tw' => 8, 'tf' => 12]]],
            'settings' => ['combos' => ['edition' => '7-16', 'methods' => ['LRFD']], 'setup' => ['cranes' => 2]]] + $this->workspace();
        $this->putJson('/api/v1/combo-generator/workspace', ['payload' => $data])->assertOk();
        $this->getJson('/api/v1/combo-generator/workspace')->assertOk()
            ->assertJsonPath('data.schemaVersion', '2.0.0')
            ->assertJsonPath('data.materials.0.Fy', 355)
            ->assertJsonPath('data.sections.0.dims.tf', 12)
            ->assertJsonPath('data.settings.combos.methods.0', 'LRFD')
            ->assertJsonPath('data.settings.setup.cranes', 2);
        $data['sections'] = ['not a section'];
        $this->putJson('/api/v1/combo-generator/workspace', ['payload' => $data])
            ->assertUnprocessable()->assertJsonValidationErrors('payload.sections.0');
    }

    public function test_workspace_is_scoped_to_authenticated_user(): void
    {
        $userA = User::factory()->create();
        $userB = User::factory()->create();
        $this->actingAs($userA)->putJson('/api/v1/combo-generator/workspace', ['payload' => $this->workspace()])->assertOk();
        $this->actingAs($userB)->getJson('/api/v1/combo-generator/workspace')->assertOk()->assertJsonPath('data', null);
        $this->actingAs($userA)->getJson('/api/v1/combo-generator/workspace')->assertOk()->assertJsonPath('data.combinations.0.id', 'GC-COMBO-0001');
    }

    public function test_unknown_load_pattern_in_combo_is_rejected(): void
    {
        $this->actingAs(User::factory()->create());
        $data = $this->workspace();
        $data['combinations'][0]['terms'][0]['loadCaseName'] = 'MISSING';
        $this->putJson('/api/v1/combo-generator/workspace', ['payload' => $data])
            ->assertUnprocessable()->assertJsonValidationErrors('payload.combinations');
        $this->assertDatabaseCount('combo_generator_workspaces', 0);
    }

    public function test_guest_cannot_access_saved_workspace(): void
    {
        $this->getJson('/api/v1/combo-generator/workspace')->assertUnauthorized();
        $this->putJson('/api/v1/combo-generator/workspace', ['payload' => $this->workspace()])->assertUnauthorized();
    }
}
