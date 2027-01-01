<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** Number of materials in the committed seed, optionally only those of some categories. */
    protected static function seededMaterials(?array $categories = null): int
    {
        $rows = json_decode(file_get_contents(base_path('../../database/seeds/materials.json')), true, 512, JSON_THROW_ON_ERROR)['materials'];

        return count($categories === null ? $rows : array_filter($rows, fn ($row) => in_array($row['category'], $categories, true)));
    }
}
