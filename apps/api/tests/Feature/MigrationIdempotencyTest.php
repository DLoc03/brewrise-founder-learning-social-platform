<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(RefreshDatabase::class);

/**
 * First-clone boot safety: a boot interrupted after some tables were
 * created but before the migrations ledger recorded them must re-run
 * to completion instead of looping on "table already exists".
 */
it('re-runs all migrations when tables exist but the ledger is missing', function () {
    // Simulate the partial first boot: every table exists (RefreshDatabase
    // migrated), but the ledger rows were never written.
    DB::table('migrations')->delete();
    expect(Schema::hasTable('users'))->toBeTrue()
        ->and(DB::table('migrations')->count())->toBe(0);

    $exit = Artisan::call('migrate', ['--force' => true]);

    expect($exit)->toBe(0)
        ->and(DB::table('migrations')->count())->toBeGreaterThan(0)
        ->and(Schema::hasTable('users'))->toBeTrue()
        ->and(Schema::hasColumn('users', 'locale'))->toBeTrue()
        ->and(Schema::hasColumn('evidence_items', 'project_id'))->toBeTrue()
        ->and(Schema::hasColumn('user_profiles', 'visibility'))->toBeTrue()
        ->and(Schema::hasTable('badge_awards'))->toBeTrue();
});

it('re-runs migrations when only the first migration ledger row is missing', function () {
    // The exact reported failure: users table exists, its ledger row does not.
    DB::table('migrations')->where('migration', 'like', '%create_users_table')->delete();

    $exit = Artisan::call('migrate', ['--force' => true]);

    expect($exit)->toBe(0)
        ->and(DB::table('migrations')->where('migration', 'like', '%create_users_table')->exists())->toBeTrue();
});

it('seeds twice without duplicating sample data', function () {
    Artisan::call('db:seed', ['--force' => true]);
    $counts = collect(['users', 'organizations', 'learning_paths', 'projects', 'badge_definitions', 'badge_awards', 'external_credentials'])
        ->mapWithKeys(fn (string $table) => [$table => DB::table($table)->count()]);

    expect($counts['users'])->toBeGreaterThan(0);

    Artisan::call('db:seed', ['--force' => true]);
    foreach ($counts as $table => $count) {
        expect(DB::table($table)->count())->toBe($count, "seed duplicated rows in {$table}");
    }
});
