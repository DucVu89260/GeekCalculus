<?php

namespace App\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Results kept with a project item. A record is { kind, slot, module, title, meta, payload }: `meta` is small and comes with every
 * list, `payload` holds the inputs and the printed report and is only read on request. Both are JSON of the browser; the server
 * checks their shape and size and does not use the values.
 */
class ProjectRecords
{
    public const KINDS = ['wind', 'sap', 'calc', 'report'];

    public const MAX_FILE = 20 * 1024 * 1024;

    private const MAX_PAYLOAD = 6 * 1024 * 1024;

    private const MAX_META = 32 * 1024;

    private const MAX_IN_FILE = 500;

    private const SHAPES = ['slot' => '/\A[a-z0-9][a-z0-9_-]{0,79}\z/', 'module' => '/\A[a-z0-9][a-z0-9_\/-]{0,79}\z/'];

    public static function query(int $item)
    {
        return DB::table('project_records as r')->where('r.project_item_id', $item)->whereNull('r.deleted_at');
    }

    /** Newest revision first, without the payloads. */
    public static function list(int $item): Collection
    {
        return self::query($item)->leftJoin('users as u', 'u.id', '=', 'r.user_id')->orderBy('r.kind')->orderBy('r.slot')->orderByDesc('r.revision')
            ->get(['r.id', 'r.kind', 'r.slot', 'r.revision', 'r.module', 'r.title', 'r.meta', 'r.created_at', 'u.name as user_name'])
            ->map(fn ($row) => ['meta' => json_decode($row->meta)] + (array) $row);
    }

    /** The newest revision of every slot, as written to a project file. */
    public static function current(int $item): array
    {
        $ids = self::query($item)->groupBy('r.kind', 'r.slot')->selectRaw('max(r.id) as id')->pluck('id');

        return DB::table('project_records')->whereIn('id', $ids)->orderBy('id')->get()
            ->map(fn ($row) => ['kind' => $row->kind, 'slot' => $row->slot, 'module' => $row->module, 'title' => $row->title, 'meta' => json_decode($row->meta), 'payload' => json_decode($row->payload)])->all();
    }

    /** Checked record from decoded JSON objects. */
    public static function check(mixed $value, string $at = ''): array
    {
        $bad = fn (string $key) => throw ValidationException::withMessages([$at.$key => ['type']]);
        if (! $value instanceof \stdClass) {
            $bad('record');
        }
        $record = [];
        if (! in_array($value->kind ?? null, self::KINDS, true)) {
            $bad('kind');
        }
        $record['kind'] = $value->kind;
        foreach (self::SHAPES as $key => $pattern) {
            if (! is_string($value->$key ?? null) || ! preg_match($pattern, $value->$key)) {
                $bad($key);
            }
            $record[$key] = $value->$key;
        }
        if (! is_string($value->title ?? null) || trim($value->title) === '' || mb_strlen($value->title) > 200) {
            $bad('title');
        }
        $record['title'] = trim($value->title);
        foreach (['meta' => self::MAX_META, 'payload' => self::MAX_PAYLOAD] as $key => $max) {
            if (! ($value->$key ?? null) instanceof \stdClass) {
                $bad($key);
            }
            $record[$key] = json_encode($value->$key, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
            abort_if(strlen($record[$key]) > $max, 413, 'The result is too large to store.');
        }

        return $record;
    }

    /** Checked records of one item of a project file. */
    public static function read(mixed $list): array
    {
        if (! is_array($list) || count($list) > self::MAX_IN_FILE) {
            throw ValidationException::withMessages(['items.records' => ['type']]);
        }

        return array_map(fn ($value) => self::check($value, 'records.'), $list);
    }

    /** Adds the next revision of the slot. Deleted revisions keep their number. Call inside a transaction that holds the project row. */
    public static function add(int $item, int $user, array $record): int
    {
        $last = (int) DB::table('project_records')->where('project_item_id', $item)->where('kind', $record['kind'])->where('slot', $record['slot'])->max('revision');

        return DB::table('project_records')->insertGetId($record + ['project_item_id' => $item, 'user_id' => $user, 'revision' => $last + 1, 'created_at' => now()]);
    }
}
