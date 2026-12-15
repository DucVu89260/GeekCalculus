<?php

namespace App\Services;

use App\Models\Material;
use Illuminate\Validation\ValidationException;

final class MemberDesignMaterialResolver
{
    /**
     * Resolve AISC Member Design input from the ONE existing Material Library.
     * Never accept the client's claimed Fy/Fu/E/G as authoritative.
     *
     * The materials table stores E, Poisson, Fy, Fu in properties JSON;
     * G is derived by isotropic elasticity, not separately hardcoded.
     */
    public function resolve(Material $material): array
    {
        if ($material->category !== 'steel') {
            throw ValidationException::withMessages([
                'material_id' => ['AISC 360-10 Member Design requires structural steel from the Material Library.'],
            ]);
        }

        $properties = $material->properties ?? [];
        $keys = [
            'fy_mpa' => 'yield_strength',
            'fu_mpa' => 'ultimate_strength',
            'e_mpa' => 'elastic_modulus',
            'poisson_ratio' => 'poisson_ratio',
        ];
        $values = [];
        foreach ($keys as $key => $storedKey) {
            $raw = $properties[$storedKey] ?? null;
            if (!is_numeric($raw) || !is_finite((float) $raw)) {
                throw ValidationException::withMessages([
                    'material_id' => ["Material {$material->code} is missing a finite {$storedKey}."],
                ]);
            }
            $values[$key] = (float) $raw;
        }
        if ($values['fy_mpa'] <= 0 || $values['fu_mpa'] < $values['fy_mpa']
            || $values['e_mpa'] <= 0 || $values['poisson_ratio'] <= -1 || $values['poisson_ratio'] >= 0.5) {
            throw ValidationException::withMessages([
                'material_id' => ['Material has invalid Fy/Fu/E/Poisson properties; correct it in the Material Library.'],
            ]);
        }

        $g = $values['e_mpa'] / (2 * (1 + $values['poisson_ratio']));
        if (!is_finite($g) || $g <= 0) {
            throw ValidationException::withMessages(['material_id' => ['Derived shear modulus G is invalid.']]);
        }

        $version = $material->updated_at?->toIso8601String();
        $basis = [
            'id' => $material->id,
            'code' => $material->code,
            'version' => $version,
            'fy_mpa' => $values['fy_mpa'],
            'fu_mpa' => $values['fu_mpa'],
            'e_mpa' => $values['e_mpa'],
            'poisson_ratio' => $values['poisson_ratio'],
            'g_mpa' => $g,
        ];
        $source = trim((string) $material->source);
        return [
            'material_id' => $material->id,
            'code' => $material->code,
            'name_vi' => $material->name_vi,
            'name_en' => $material->name_en,
            'category' => 'steel',
            'material' => [
                'fy_mpa' => $values['fy_mpa'],
                'fu_mpa' => $values['fu_mpa'],
                'e_mpa' => $values['e_mpa'],
            ],
            'member' => ['g_mpa' => $g],
            'poisson_ratio' => $values['poisson_ratio'],
            'units' => ['stress' => 'MPa'],
            'source' => $source,
            'source_kind' => 'MATERIAL_LIBRARY_DB',
            'material_updated_at' => $version,
            'material_checksum' => hash('sha256', json_encode($basis, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION)),
            'review_required' => $source === '' || stripos($source, 'illustrative') !== false,
            'review_note' => 'Library data are not independently verified against material certificates or the applicable AISC steel specification.',
        ];
    }
}
