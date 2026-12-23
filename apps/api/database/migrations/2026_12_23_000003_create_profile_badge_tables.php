<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * BR-008: public profiles, badges with provenance, external credentials.
 * Guarded so the migration is safe to re-run on partially migrated databases.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('user_profiles') && ! Schema::hasColumn('user_profiles', 'visibility')) {
            Schema::table('user_profiles', function (Blueprint $table) {
                $table->string('visibility')->default('public');
            });
        }

        if (! Schema::hasTable('badge_definitions')) Schema::create('badge_definitions', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('title');
            $table->text('description')->nullable();
            $table->timestamps();
        });

        if (! Schema::hasTable('badge_awards')) Schema::create('badge_awards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('badge_definition_id')->constrained()->cascadeOnDelete();
            $table->foreignId('evidence_item_id')->nullable()->constrained()->nullOnDelete();
            $table->string('trust_label');
            $table->timestamp('awarded_at')->nullable();
            $table->timestamps();
            // Note: rows with a null evidence_item_id are not deduplicated by
            // this index on SQLite/MySQL; BadgeAwarder::award() guards those
            // with firstOrCreate so backfills stay idempotent.
            $table->unique(['user_id', 'badge_definition_id', 'evidence_item_id']);
            $table->index(['user_id', 'awarded_at']);
        });

        if (! Schema::hasTable('external_credentials')) Schema::create('external_credentials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('issuer');
            $table->string('trust_label')->default('self_declared');
            $table->date('issued_on')->nullable();
            $table->timestamps();
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('external_credentials');
        Schema::dropIfExists('badge_awards');
        Schema::dropIfExists('badge_definitions');
        if (Schema::hasTable('user_profiles') && Schema::hasColumn('user_profiles', 'visibility')) {
            Schema::table('user_profiles', function (Blueprint $table) {
                $table->dropColumn('visibility');
            });
        }
    }
};
