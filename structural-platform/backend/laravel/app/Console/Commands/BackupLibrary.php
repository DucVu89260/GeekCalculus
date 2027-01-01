<?php

namespace App\Console\Commands;

use App\Services\LibraryArchive;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

class BackupLibrary extends Command
{
    protected $signature = 'library:backup {file? : Target file; default storage/app/private/library-backups/library-<time>.json}';

    protected $description = 'Write materials, section types and sections to a JSON file that library:restore and the admin page can load on any server.';

    public function handle(LibraryArchive $archive): int
    {
        $file = $this->argument('file') ?: storage_path('app/private/library-backups/library-'.now()->format('Ymd-His-v').'.json');
        if (File::exists($file)) {
            $this->error('File already exists: '.$file);

            return self::FAILURE;
        }
        $data = $archive->export();
        $text = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        File::ensureDirectoryExists(dirname($file), 0700);
        // Read the file back: a full disk must not pass for a backup.
        if (File::put($file, $text) !== strlen($text) || File::get($file) !== $text) {
            $this->error('The backup could not be written: '.$file);

            return self::FAILURE;
        }
        $this->info(sprintf('%d materials, %d section types, %d sections: %s', count($data['materials']), count($data['section_types']), count($data['sections']), $file));

        return self::SUCCESS;
    }
}
