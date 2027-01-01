<?php

namespace App\Http\Controllers;

use App\Services\ProjectRecords;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Stored results of a project item, with the access rules of its project. */
class ProjectRecordController extends ProjectController
{
    private function found(int $item, int $record): object
    {
        return ProjectRecords::query($item)->where('r.id', $record)->first() ?? abort(404, 'Record not found.');
    }

    public function records(Request $request, int $id, int $item): JsonResponse
    {
        $this->project($request, $id);
        $this->item($id, $item);

        return response()->json(['data' => ProjectRecords::list($item)]);
    }

    public function record(Request $request, int $id, int $item, int $record): JsonResponse
    {
        $this->project($request, $id);
        $this->item($id, $item);
        $row = $this->found($item, $record);

        return response()->json(['data' => ['meta' => json_decode($row->meta), 'payload' => json_decode($row->payload)]
            + array_intersect_key((array) $row, array_flip(['id', 'kind', 'slot', 'revision', 'module', 'title', 'created_at']))]);
    }

    public function storeRecord(Request $request, int $id, int $item): JsonResponse
    {
        $input = ProjectRecords::check(json_decode($request->getContent()));
        DB::transaction(function () use ($request, $id, $item, $input) {
            $this->project($request, $id, true);
            $row = $this->item($id, $item);
            abort_if($row->kind !== 'steel', 422, 'This item holds no calculations.');
            ProjectRecords::add($item, $request->user()->id, $input);
            DB::table('projects')->where('id', $id)->update(['updated_at' => now()]);
            $this->log($request, $id, $item, 'stored', mb_substr("{$row->name}: {$input['title']}", 0, 160));
        });

        return response()->json(['data' => ProjectRecords::list($item)], 201);
    }

    public function destroyRecord(Request $request, int $id, int $item, int $record): JsonResponse
    {
        DB::transaction(function () use ($request, $id, $item, $record) {
            $this->project($request, $id, true);
            $row = $this->item($id, $item);
            $found = $this->found($item, $record);
            abort_if($found->kind === 'report', 422, 'An issued report is kept.');
            DB::table('project_records')->where('id', $record)->update(['deleted_at' => now()]);
            $this->log($request, $id, $item, 'removed', mb_substr("{$row->name}: {$found->title}, {$found->revision}", 0, 160));
        });

        return response()->json(['data' => ProjectRecords::list($item)]);
    }
}
