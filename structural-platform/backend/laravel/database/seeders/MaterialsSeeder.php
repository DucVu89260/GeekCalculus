<?php

namespace Database\Seeders;

use App\Models\Material;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Adds the standard material library of database/seeds/materials.json once per seed version.
 * Records an administrator entered or edited are kept, and a record deleted after an earlier seed is not brought back.
 * Rows that a later seed changed are updated only while they equal the row of the earlier seed (materials-superseded.json).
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
        $earlier = $read('materials-superseded.json');
        $superseded = collect($earlier['materials'])->groupBy('code');
        $kept = DB::transaction(function () use ($seed, $samples, $earlier, $superseded) {
            $kept = [];
            $installed = DB::table('library_seed_state')->pluck('version')->all();
            $offered = array_merge([], ...array_values(array_intersect_key($earlier['versions'], array_flip($installed))));
            $reserved = DB::table('catalog_options')->where('kind', '!=', 'materials')->pluck('code')->all();
            foreach ($seed['materials'] as $data) {
                $row = Material::where('code', $data['code'])->first();
                $sample = $samples[$data['code']] ?? null;
                // The first release shipped four illustrative samples. They are replaced only while untouched.
                $untouched = $row && $sample && $row->properties == $sample['properties'] && $row->source === $sample['source']
                    && $row->name_vi === $sample['name_vi'] && $row->name_en === $sample['name_en'];
                $untouched = $untouched || ($row && ($superseded[$data['code']] ?? collect())->contains(fn ($old) => $row->only(array_keys($old)) == $old));
                if (! $row && in_array($data['code'], $offered, true)) {
                    continue; // deleted by an administrator
                }
                if ($row && $row->only(array_keys($data)) == $data) {
                    continue;
                }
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
