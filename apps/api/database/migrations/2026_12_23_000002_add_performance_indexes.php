<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Indexes for the queries every page makes: acting-context memberships,
 * investor discovery/portfolio, and notifications. Guarded so the
 * migration is safe to re-run on partially migrated databases.
 */
return new class extends Migration
{
    /** @var array<string, array<int, string>> */
    private array $indexes = [
        'organization_members' => ['user_id', 'status'],
        'projects' => ['visibility', 'stage'],
        'investor_connections' => ['investor_user_id', 'status'],
        'investment_commitments' => ['investor_user_id', 'status'],
        'user_notifications' => ['user_id', 'created_at'],
        'connection_events' => ['subject_type', 'subject_id', 'created_at'],
    ];

    public function up(): void
    {
        foreach ($this->indexes as $table => $columns) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            $name = $table.'_'.implode('_', $columns).'_index';
            if (! Schema::hasIndex($table, $name)) {
                Schema::table($table, fn (Blueprint $t) => $t->index($columns, $name));
            }
        }
    }

    public function down(): void
    {
        foreach ($this->indexes as $table => $columns) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            $name = $table.'_'.implode('_', $columns).'_index';
            if (Schema::hasIndex($table, $name)) {
                Schema::table($table, fn (Blueprint $t) => $t->dropIndex($name));
            }
        }
    }
};
