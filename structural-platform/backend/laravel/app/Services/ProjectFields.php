<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

/**
 * Checks the data of projects and items against standards/project/fields.json.
 * Same rules and reasons as checkData in standards/project/fields.mjs.
 */
class ProjectFields
{
    private const LINE_TEXT = ['name' => 200, 'zone' => 120, 'source' => 300];

    private const MAPS = '~^https://(www\.google\.[a-z.]{2,6}/maps|maps\.google\.[a-z.]{2,6}|maps\.app\.goo\.gl|goo\.gl/maps)([/?#]|$)~D';

    private static ?array $spec = null;

    public static function spec(): array
    {
        return self::$spec ??= json_decode(file_get_contents(base_path('../../standards/project/fields.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    public static function kinds(): array
    {
        return array_column(self::spec()['types'], 0);
    }

    public static function statuses(): array
    {
        return array_column(self::spec()['statuses'], 0);
    }

    /** The data without blank values. `$kind` is null for the project itself. */
    public static function check(mixed $input, ?string $kind, string $prefix = 'data'): array
    {
        if (! is_array($input) || ($input !== [] && array_is_list($input))) {
            throw ValidationException::withMessages([$prefix => 'type']);
        }
        $sections = $kind === null ? self::spec()['project'] : self::spec()['item'][$kind];
        $known = array_column(array_merge(...array_column($sections, 'fields')), null, 'key');
        $data = $errors = [];
        foreach ($input as $key => $value) {
            if (! isset($known[$key])) {
                $errors["$prefix.$key"] = 'unknown';
            } elseif ($value !== null && $value !== '') {
                $reason = self::problem($known[$key], $value);
                $reason ? $errors["$prefix.$key"] = $reason : $data[$key] = $value;
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        return $data;
    }

    private static function problem(array $field, mixed $value): ?string
    {
        switch ($field['kind']) {
            case 'check':
                return is_bool($value) ? null : 'type';
            case 'num':
                if (! is_int($value) && ! is_float($value)) {
                    return 'type';
                }

                return $value < ($field['min'] ?? -INF) || $value > ($field['max'] ?? INF) || (($field['integer'] ?? false) && floor($value) != $value) ? 'range' : null;
            case 'select':
                return in_array($value, array_column($field['options'], 0), true) ? null : 'option';
            case 'lines':
                return is_array($value) && array_is_list($value) && count($value) <= $field['max'] && count(array_filter($value, self::line(...))) === count($value) ? null : 'lines';
        }
        if (! is_string($value)) {
            return 'type';
        }
        if (mb_strlen($value) > ($field['max'] ?? 64)) {
            return 'length';
        }
        if ($field['kind'] === 'map' && ! preg_match(self::MAPS, $value)) {
            return 'map';
        }

        return in_array($field['kind'], ['material', 'wind_place', 'seismic_place'], true) && ! preg_match('/^[A-Za-z0-9_-]+$/D', $value) ? 'type' : null;
    }

    private static function line(mixed $line): bool
    {
        if (! is_array($line) || ! in_array($line['by'] ?? null, ['q', 't'], true)) {
            return false;
        }
        foreach ($line as $key => $value) {
            $ok = match (true) {
                $key === 'by' => true,
                in_array($key, ['q', 't', 'gamma'], true) => $value === null || ((is_int($value) || is_float($value)) && $value >= 0 && $value <= 100000),
                isset(self::LINE_TEXT[$key]) => $value === null || (is_string($value) && mb_strlen($value) <= self::LINE_TEXT[$key]),
                default => false,
            };
            if (! $ok) {
                return false;
            }
        }

        return true;
    }

    /** Changed values as [key => [before, after]]; the order of object keys does not count. */
    public static function changes(array $before, array $after): array
    {
        $changed = [];
        foreach (array_unique([...array_keys($before), ...array_keys($after)]) as $key) {
            if (self::stable($before[$key] ?? null) !== self::stable($after[$key] ?? null)) {
                $changed[$key] = [$before[$key] ?? null, $after[$key] ?? null];
            }
        }

        return $changed;
    }

    private static function stable(mixed $value): string
    {
        $sort = function (mixed $v) use (&$sort) {
            if (is_array($v)) {
                if (! array_is_list($v)) {
                    ksort($v);
                }

                return array_map($sort, $v);
            }

            return is_int($v) ? (float) $v : $v;
        };

        return json_encode($sort($value), JSON_THROW_ON_ERROR);
    }
}
