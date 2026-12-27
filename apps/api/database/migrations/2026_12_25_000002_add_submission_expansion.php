<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A2 submission expansion: per-assignment submission configuration
 * (modes, allowed file types, size/count caps), rich-text blocks on
 * submissions (content becomes nullable so file/URL-only submissions
 * are valid), private file attachments, submission links, and learner
 * drafts that never count as attempts. Every step is guarded so the
 * migration is safe to re-run on partially migrated databases; the
 * content-nullable change only runs while the column is still NOT NULL
 * (recreating the table on SQLite would otherwise fight the foreign
 * keys that reference submissions).
 */
return new class extends Migration
{
    private const DEFAULT_MODES = ['text', 'file', 'url'];

    private const DEFAULT_FILE_TYPES = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
        'txt', 'md', 'csv', 'png', 'jpg', 'jpeg', 'webp', 'zip',
    ];

    public function up(): void
    {
        if (Schema::hasTable('assignments')) {
            $columns = [
                'submission_modes' => fn (Blueprint $t) => $t->json('submission_modes')->nullable(),
                'allowed_file_types' => fn (Blueprint $t) => $t->json('allowed_file_types')->nullable(),
                'max_file_size_mb' => fn (Blueprint $t) => $t->unsignedInteger('max_file_size_mb')->default(10),
                'max_files' => fn (Blueprint $t) => $t->unsignedInteger('max_files')->default(5),
            ];
            foreach ($columns as $name => $definition) {
                if (! Schema::hasColumn('assignments', $name)) {
                    Schema::table('assignments', $definition);
                }
            }
            // Existing assignments keep accepting every mode/type.
            DB::table('assignments')->whereNull('submission_modes')
                ->update(['submission_modes' => json_encode(self::DEFAULT_MODES)]);
            DB::table('assignments')->whereNull('allowed_file_types')
                ->update(['allowed_file_types' => json_encode(self::DEFAULT_FILE_TYPES)]);
            DB::table('assignments')->whereNull('max_file_size_mb')->update(['max_file_size_mb' => 10]);
            DB::table('assignments')->whereNull('max_files')->update(['max_files' => 5]);
        }

        if (Schema::hasTable('submissions')) {
            if (Schema::hasColumn('submissions', 'content') && $this->contentIsNotNullable()) {
                Schema::table('submissions', fn (Blueprint $t) => $t->text('content')->nullable()->change());
            }
            if (! Schema::hasColumn('submissions', 'content_format')) {
                Schema::table('submissions', fn (Blueprint $t) => $t->string('content_format')->default('plain'));
            }
            if (! Schema::hasColumn('submissions', 'content_blocks')) {
                Schema::table('submissions', fn (Blueprint $t) => $t->json('content_blocks')->nullable());
            }
        }

        if (! Schema::hasTable('submission_drafts')) {
            Schema::create('submission_drafts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
                $table->foreignId('enrollment_id')->constrained()->cascadeOnDelete();
                $table->foreignId('assignment_id')->constrained()->cascadeOnDelete();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->text('content')->nullable();
                $table->string('content_format')->default('plain');
                $table->json('content_blocks')->nullable();
                $table->json('links')->nullable();
                // Optimistic-lock version, incremented on every save.
                $table->unsignedInteger('version')->default(1);
                $table->timestamps();
                $table->unique(['enrollment_id', 'assignment_id']);
            });
        }

        if (! Schema::hasTable('submission_attachments')) {
            Schema::create('submission_attachments', function (Blueprint $table) {
                $table->id();
                // Exactly one of submission_id / draft_id is set: a draft
                // attachment is re-pointed at the submission on submit.
                $table->foreignId('submission_id')->nullable()->constrained()->cascadeOnDelete();
                $table->foreignId('draft_id')->nullable()->constrained('submission_drafts')->nullOnDelete();
                $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->string('original_name');
                $table->string('stored_name');
                // Private-disk path (submissions/{organization_id}/...);
                // never exposed in API payloads or public URLs.
                $table->string('path');
                $table->string('mime');
                $table->string('extension', 16);
                $table->unsignedBigInteger('size');
                $table->string('sha256', 64);
                // No malware scanner exists yet; never claim otherwise.
                $table->string('scan_status')->default('not_scanned');
                $table->timestamps();
                $table->index(['organization_id', 'user_id']);
            });
        }

        if (! Schema::hasTable('submission_links')) {
            Schema::create('submission_links', function (Blueprint $table) {
                $table->id();
                $table->foreignId('submission_id')->constrained()->cascadeOnDelete();
                $table->string('url', 2048);
                $table->string('title')->nullable();
                $table->unsignedInteger('sort_order')->default(0);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('submission_links');
        Schema::dropIfExists('submission_attachments');
        Schema::dropIfExists('submission_drafts');

        if (Schema::hasTable('submissions')) {
            foreach (['content_blocks', 'content_format'] as $name) {
                if (Schema::hasColumn('submissions', $name)) {
                    Schema::table('submissions', fn (Blueprint $t) => $t->dropColumn($name));
                }
            }
            // Only restore NOT NULL when no file/URL-only rows exist.
            if (Schema::hasColumn('submissions', 'content')
                && ! $this->contentIsNotNullable()
                && ! DB::table('submissions')->whereNull('content')->exists()) {
                Schema::table('submissions', fn (Blueprint $t) => $t->text('content')->nullable(false)->change());
            }
        }

        if (Schema::hasTable('assignments')) {
            foreach (['submission_modes', 'allowed_file_types', 'max_file_size_mb', 'max_files'] as $name) {
                if (Schema::hasColumn('assignments', $name)) {
                    Schema::table('assignments', fn (Blueprint $t) => $t->dropColumn($name));
                }
            }
        }
    }

    /** Whether submissions.content is still NOT NULL (driver-aware). */
    private function contentIsNotNullable(): bool
    {
        $driver = DB::connection()->getDriverName();

        if ($driver === 'sqlite') {
            foreach (DB::select('PRAGMA table_info(submissions)') as $column) {
                if ($column->name === 'content') {
                    return (bool) $column->notnull;
                }
            }

            return false;
        }

        if ($driver === 'mysql') {
            $row = DB::selectOne(
                "SELECT IS_NULLABLE AS is_nullable FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'submissions' AND COLUMN_NAME = 'content'"
            );

            return $row !== null && strtoupper((string) $row->is_nullable) === 'NO';
        }

        return false;
    }
};
