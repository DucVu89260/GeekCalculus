<?php

namespace Database\Seeders;

use App\Models\Material;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Adds the standard material library of database/seeds/materials.json once per seed version.
 * Records an administrator entered or edited are kept, and a record deleted after this seed is not brought back.
 */
class MaterialsSeeder extends Seeder
{
    public function run(): void
    {
        $read = fn (string $file) => json_decode(file_get_contents(base_path('../../database/seeds/'.$file)), true, 512, JSON_THROW_ON_ERROR);
        $seed = $read('materials.json');
        if (DB::table('library_seed_state')->where('version', $seed['version'])->exists()) {
            return;
        }
        $samples = array_column($read('engineering-data.json')['materials'], null, 'code');
        $kept = DB::transaction(function () use ($seed, $samples) {
            $kept = [];
            $reserved = DB::table('catalog_options')->where('kind', '!=', 'materials')->pluck('code')->all();
            foreach ($seed['materials'] as $data) {
                $row = Material::where('code', $data['code'])->first();
                $sample = $samples[$data['code']] ?? null;
                // The first release shipped four illustrative samples. They are replaced only while untouched.
                $untouched = $row && $sample && $row->properties == $sample['properties'] && $row->source === $sample['source']
                    && $row->name_vi === $sample['name_vi'] && $row->name_en === $sample['name_en'];
                if (($row && ! $untouched) || in_array($data['code'], $reserved, true)) {
                    $kept[] = $data['code'];

                    continue;
                }
                ($row ?? new Material)->fill($data)->save();
            }
            DB::table('library_seed_state')->insert(['version' => $seed['version']]);

            return $kept;
        });
        if ($kept) {
            $this->command?->warn('Existing materials kept as they are: '.implode(', ', $kept));
        }
    }
}
