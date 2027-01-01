<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Material extends Model
{
    /** Categories offered as the main material of a project. Bolts, anchors and electrodes are not. */
    public const PROJECT_CATEGORIES = ['steel', 'concrete', 'rebar'];

    /** Fields written besides code, names, category and properties. Clients that omit them keep the stored values. */
    public const DETAILS = ['design_code', 'standard', 'grade', 'status', 'source', 'note_vi', 'note_en', 'equivalents'];

    protected $guarded = ['id'];

    protected $casts = ['properties' => 'array', 'equivalents' => 'array'];

    /** Keeps the material list of the project form in step with this record. */
    public function syncProjectOption(): void
    {
        if (! in_array($this->category, self::PROJECT_CATEGORIES, true)) {
            DB::table('catalog_options')->where('code', $this->code)->where('kind', 'materials')->delete();

            return;
        }
        DB::table('catalog_options')->updateOrInsert(['code' => $this->code], ['kind' => 'materials', 'sort_order' => 100 + array_search($this->category, self::PROJECT_CATEGORIES, true)]);
        foreach (['vi' => $this->name_vi, 'en' => $this->name_en] as $locale => $name) {
            DB::table('catalog_option_translations')->updateOrInsert(['option_code' => $this->code, 'locale' => $locale], ['name' => $name]);
        }
    }

    /** Codes of the materials that name this code as their equivalent. */
    public static function referring(string $code): array
    {
        return self::whereNotNull('equivalents')->get(['code', 'equivalents'])
            ->filter(fn ($row) => in_array($code, array_column($row->equivalents ?? [], 'code'), true))->pluck('code')->all();
    }

    /** Codes named as equivalents that are not in the library. */
    public static function danglingEquivalents(): array
    {
        $codes = self::pluck('code')->all();
        $named = self::whereNotNull('equivalents')->get(['equivalents'])->flatMap(fn ($row) => array_column($row->equivalents ?? [], 'code'));

        return array_values(array_diff($named->unique()->all(), $codes));
    }
}
