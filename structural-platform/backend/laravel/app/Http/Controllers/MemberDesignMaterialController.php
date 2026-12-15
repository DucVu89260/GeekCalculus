<?php

namespace App\Http\Controllers;

use App\Models\Material;
use App\Services\MemberDesignMaterialResolver;
use Illuminate\Http\Request;

class MemberDesignMaterialController extends Controller
{
    public function index(Request $request, MemberDesignMaterialResolver $resolver)
    {
        $rows = Material::query()->where('category', 'steel')->orderBy('code')->get();

        return response()->json([
            'data' => $rows->map(fn (Material $material) => $resolver->resolve($material))->values(),
            'standard' => 'ANSI/AISC 360-10',
            'material_source' => 'DB_MATERIAL_LIBRARY',
        ]);
    }

    public function show(Material $material, MemberDesignMaterialResolver $resolver)
    {
        return response()->json(['data' => $resolver->resolve($material)]);
    }
}
