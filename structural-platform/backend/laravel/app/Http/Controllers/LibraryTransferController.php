<?php

namespace App\Http\Controllers;

use App\Services\LibraryArchive;
use Illuminate\Http\Request;

class LibraryTransferController extends Controller
{
    public function export(LibraryArchive $archive)
    {
        return response()->json(['data' => $archive->export()])->header('Cache-Control', 'no-store');
    }

    public function import(Request $request, LibraryArchive $archive)
    {
        abort_if(strlen($request->getContent()) > 10 * 1024 * 1024, 413, 'Library file exceeds 10 MB.');

        return response()->json(['data' => $archive->import($request->all())]);
    }
}
