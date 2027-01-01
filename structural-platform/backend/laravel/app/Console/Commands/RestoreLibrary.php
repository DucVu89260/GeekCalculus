<?php

namespace App\Console\Commands;

use App\Services\LibraryArchive;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class RestoreLibrary extends Command
{
    protected $signature = 'library:restore {file} {--overwrite : Replace records that have the same code; without it they are kept}';

    protected $description = 'Load a library backup. The current library is backed up first; records missing from the file are kept.';

    public function handle(LibraryArchive $archive): int
    {
        $file = $this->argument('file');
        $data = File::exists($file) ? json_decode(File::get($file), true) : null;
        if (! is_array($data)) {
            $this->error('Not a readable JSON file: '.$file);

            return self::FAILURE;
        }
        if ($this->call('library:backup') !== self::SUCCESS) {
            return self::FAILURE;
        }
        try {
            $counts = $archive->import(['mode' => $this->option('overwrite') ? 'overwrite' : 'skip', 'archive' => $data]);
        } catch (ValidationException $exception) {
            foreach ($exception->errors() as $key => $messages) {
                $this->error($key.': '.implode(' ', $messages));
            }

            return self::FAILURE;
        } catch (HttpException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }
        $this->info(sprintf('Created %d, updated %d, kept %d.', $counts['created'], $counts['updated'], $counts['skipped']));

        return self::SUCCESS;
    }
}
