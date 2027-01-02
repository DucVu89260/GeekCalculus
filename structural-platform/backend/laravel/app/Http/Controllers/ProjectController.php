<?php

namespace App\Http\Controllers;

use App\Services\ProjectFields;
use App\Services\ProjectRecords;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Projects and their items. A user reaches their own projects, an administrator all of them. Deleting only marks a row. */
class ProjectController extends Controller
{
    protected const FORMAT = 'geekcalculus-project';

    private const MAX_ITEMS = 200;

    private const NAME = ['string', 'max:160', 'regex:/\S/u'];

    protected function projects(Request $request)
    {
        return DB::table('projects')->whereNull('deleted_at')
            ->when($request->user()->role !== 'admin', fn ($q) => $q->where('user_id', $request->user()->id));
    }

    protected function project(Request $request, int $id, bool $lock = false): object
    {
        return $this->projects($request)->where('id', $id)->when($lock, fn ($q) => $q->lockForUpdate())->first() ?? abort(404, 'Project not found.');
    }

    protected function items(int $project)
    {
        return DB::table('project_items')->where('project_id', $project)->whereNull('deleted_at');
    }

    protected function item(int $project, int $id): object
    {
        return $this->items($project)->where('id', $id)->first() ?? abort(404, 'Item not found.');
    }

    protected static function decode(?string $json): array
    {
        return $json === null ? [] : json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    }

    protected static function encode(array $data): string
    {
        return json_encode((object) $data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }

    protected static function present(object $row): array
    {
        $keys = ['id', 'name', 'status', 'version', 'created_at', 'updated_at', ...(isset($row->project_id) ? ['project_id', 'kind'] : [])];

        return array_intersect_key((array) $row, array_flip($keys)) + ['data' => (object) self::decode($row->data)];
    }

    protected function full(Request $request, int $id): array
    {
        return self::present($this->project($request, $id)) + ['items' => $this->items($id)->orderBy('position')->orderBy('id')->get()->map(self::present(...))->all()];
    }

    protected function log(Request $request, int $project, ?int $item, string $action, string $subject, array $changes = []): void
    {
        DB::table('project_changes')->insert(['project_id' => $project, 'project_item_id' => $item, 'user_id' => $request->user()->id, 'action' => $action,
            'subject' => $subject, 'changes' => $changes ? self::encode($changes) : null, 'created_at' => now()]);
    }

    /** The form saves while the user types, so edits of one row in a row by one user within ten minutes are one entry. */
    private function logEdit(Request $request, int $project, ?int $item, string $subject, array $changes): void
    {
        $last = DB::table('project_changes')->where('project_id', $project)->orderByDesc('id')->first();
        $same = $last && $last->action === 'updated' && $last->user_id === $request->user()->id && $last->project_item_id === $item && $last->created_at >= now()->subMinutes(10)->toDateTimeString();
        if (! $same) {
            $this->log($request, $project, $item, 'updated', $subject, $changes);

            return;
        }
        $all = self::decode($last->changes);
        foreach ($changes as $key => [$old, $new]) {
            $all[$key] = [array_key_exists($key, $all) ? $all[$key][0] : $old, $new];
        }
        $all = array_filter($all, fn (array $pair) => self::encode([$pair[0]]) !== self::encode([$pair[1]]));
        $row = DB::table('project_changes')->where('id', $last->id);
        $all ? $row->update(['subject' => $subject, 'changes' => self::encode($all)]) : $row->delete();
    }

    public function index(Request $request): JsonResponse
    {
        $rows = $this->projects($request)->orderByDesc('updated_at')->orderByDesc('id')->paginate(50);
        $counts = DB::table('project_items')->whereIn('project_id', $rows->pluck('id'))->whereNull('deleted_at')->groupBy('project_id')->selectRaw('project_id, count(*) as total')->pluck('total', 'project_id');

        return response()->json(['data' => $rows->getCollection()->map(fn ($row) => ['item_count' => (int) ($counts[$row->id] ?? 0), 'code' => self::decode($row->data)['code'] ?? null] + array_diff_key(self::present($row), ['data' => 1])),
            'meta' => ['current_page' => $rows->currentPage(), 'last_page' => $rows->lastPage(), 'total' => $rows->total()]]);
    }

    public function store(Request $request): JsonResponse
    {
        $name = trim($request->validate(['name' => ['required', ...self::NAME]])['name']);
        $id = DB::transaction(function () use ($request, $name) {
            $id = $this->insertProject($request, $name, 'draft', []);
            $this->log($request, $id, null, 'created', $name);

            return $id;
        });

        return response()->json(['data' => $this->full($request, $id)], 201);
    }

    private function insertProject(Request $request, string $name, string $status, array $data): int
    {
        return DB::table('projects')->insertGetId(['name' => $name, 'status' => $status, 'data' => self::encode($data), 'user_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function insertItem(int $project, int $position, string $kind, string $name, string $status, array $data): int
    {
        return DB::table('project_items')->insertGetId(['project_id' => $project, 'position' => $position, 'kind' => $kind, 'name' => $name, 'status' => $status, 'data' => self::encode($data), 'created_at' => now(), 'updated_at' => now()]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        return response()->json(['data' => $this->full($request, $id)]);
    }

    /** Saves name, status and data of a row read at `version`; 409 when someone saved it in between. */
    private function save(Request $request, string $table, object $row, ?string $kind, int $project): void
    {
        $input = $request->validate(['version' => ['required', 'integer'], 'name' => ['sometimes', 'required', ...self::NAME],
            'status' => ['sometimes', Rule::in([...ProjectFields::statuses(), $row->status])], 'data' => ['sometimes', 'array']]);
        abort_if($input['version'] !== (int) $row->version, 409, 'The record was changed by another save. Load it again.');
        $before = self::decode($row->data);
        $after = array_key_exists('data', $input) ? ProjectFields::check($request->input('data'), $kind) : $before;
        $name = trim($input['name'] ?? $row->name);
        $status = $input['status'] ?? $row->status;
        $changes = ProjectFields::changes(['$name' => $row->name, '$status' => $row->status] + $before, ['$name' => $name, '$status' => $status] + $after);
        if (! $changes) {
            return;
        }
        DB::table($table)->where('id', $row->id)->update(['name' => $name, 'status' => $status, 'data' => self::encode($after), 'version' => $row->version + 1, 'updated_at' => now()]);
        if ($table === 'project_items') {
            DB::table('projects')->where('id', $project)->update(['updated_at' => now()]);
        }
        $this->logEdit($request, $project, $kind === null ? null : $row->id, $name, $changes);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        DB::transaction(fn () => $this->save($request, 'projects', $this->project($request, $id, true), null, $id));

        return response()->json(['data' => $this->full($request, $id)]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        DB::transaction(function () use ($request, $id) {
            $row = $this->project($request, $id, true);
            DB::table('projects')->where('id', $id)->update(['deleted_at' => now()]);
            $this->log($request, $id, null, 'deleted', $row->name);
        });

        return response()->json(['data' => null]);
    }

    public function storeItem(Request $request, int $id): JsonResponse
    {
        $input = $request->validate(['name' => ['required', ...self::NAME], 'kind' => ['required', Rule::in(ProjectFields::kinds())]]);
        DB::transaction(function () use ($request, $id, $input) {
            $this->project($request, $id, true);
            abort_if($this->items($id)->count() >= self::MAX_ITEMS, 422, 'Too many items in one project.');
            $name = trim($input['name']);
            $item = $this->insertItem($id, 1 + (int) $this->items($id)->max('position'), $input['kind'], $name, 'draft', []);
            DB::table('projects')->where('id', $id)->update(['updated_at' => now()]);
            $this->log($request, $id, $item, 'created', $name);
        });

        return response()->json(['data' => $this->full($request, $id)], 201);
    }

    public function updateItem(Request $request, int $id, int $item): JsonResponse
    {
        DB::transaction(function () use ($request, $id, $item) {
            $this->project($request, $id, true);
            $row = $this->item($id, $item);
            $this->save($request, 'project_items', $row, $row->kind, $id);
        });

        return response()->json(['data' => $this->full($request, $id)]);
    }

    public function destroyItem(Request $request, int $id, int $item): JsonResponse
    {
        DB::transaction(function () use ($request, $id, $item) {
            $this->project($request, $id, true);
            $row = $this->item($id, $item);
            DB::table('project_items')->where('id', $item)->update(['deleted_at' => now()]);
            DB::table('projects')->where('id', $id)->update(['updated_at' => now()]);
            $this->log($request, $id, $item, 'deleted', $row->name);
        });

        return response()->json(['data' => $this->full($request, $id)]);
    }

    public function changes(Request $request, int $id): JsonResponse
    {
        $this->project($request, $id);
        $rows = DB::table('project_changes as c')->leftJoin('users as u', 'u.id', '=', 'c.user_id')->where('c.project_id', $id)
            ->orderByDesc('c.id')->limit(200)->get(['c.id', 'c.project_item_id as item_id', 'c.action', 'c.subject', 'c.changes', 'c.created_at', 'u.name as user_name']);

        return response()->json(['data' => $rows->map(fn ($row) => ['changes' => (object) self::decode($row->changes)] + (array) $row)]);
    }

    /** One file with the project and its items, without accounts, ids or the change log. */
    public function export(Request $request, int $id): JsonResponse
    {
        $strip = fn (array $row) => array_intersect_key($row, array_flip(['name', 'status', 'kind', 'data']));
        $project = $this->full($request, $id);
        $items = array_map(fn (array $item) => $strip($item) + ['records' => ProjectRecords::current($item['id'])], $project['items']);

        return response()->json(['data' => ['format' => self::FORMAT, 'version' => 1, 'project' => $strip($project), 'items' => $items]])->header('Cache-Control', 'no-store');
    }

    /** Always makes a new project, so a file never overwrites one. */
    public function import(Request $request): JsonResponse
    {
        abort_if(strlen($request->getContent()) > ProjectRecords::MAX_FILE, 413, 'The project file is too large.');
        $status = fn () => ['required', 'string', Rule::in(ProjectFields::statuses())];
        $input = $request->validate(['format' => ['required', Rule::in([self::FORMAT])], 'version' => ['required', Rule::in([1])],
            'project' => ['required', 'array'], 'project.name' => ['required', ...self::NAME], 'project.status' => $status(), 'project.data' => ['present', 'array'],
            'items' => ['present', 'array', 'list', 'max:'.self::MAX_ITEMS], 'items.*.name' => ['required', ...self::NAME], 'items.*.status' => $status(),
            'items.*.kind' => ['required', 'string', Rule::in(ProjectFields::kinds())], 'items.*.data' => ['present', 'array']]);
        $data = ProjectFields::check($request->input('project.data'), null, 'project.data');
        $items = [];
        foreach ($input['items'] as $i => $item) {
            $items[] = ['data' => ProjectFields::check($request->input("items.$i.data"), $item['kind'], "items.$i.data")] + $item;
        }
        // Read again as objects: the stored results keep the difference between {} and [].
        $records = array_map(fn ($item) => ProjectRecords::read($item->records ?? []), json_decode($request->getContent(), false, 512, JSON_THROW_ON_ERROR)->items);
        $id = DB::transaction(function () use ($request, $input, $data, $items, $records) {
            $name = trim($input['project']['name']);
            $id = $this->insertProject($request, $name, $input['project']['status'], $data);
            foreach ($items as $i => $item) {
                $row = $this->insertItem($id, $i + 1, $item['kind'], trim($item['name']), $item['status'], $item['data']);
                foreach ($records[$i] as $record) {
                    ProjectRecords::add($row, $request->user()->id, $record);
                }
            }
            $this->log($request, $id, null, 'imported', $name);

            return $id;
        });

        return response()->json(['data' => $this->full($request, $id)], 201);
    }
}
