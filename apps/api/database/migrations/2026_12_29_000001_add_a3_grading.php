<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A3 grading: per-assignment grading configuration (pass/fail or a
 * fixed 100-point score scale with a passing threshold and an optional
 * rubric whose criteria sum to 100), score snapshots on each instructor
 * review (so later configuration edits never rewrite published
 * results), regrade/override reasons, an idempotency key against
 * double submission, and private per-instructor review drafts with an
 * optimistic-lock version. Existing assignments keep the legacy
 * pass/fail behaviour; existing reviews keep a null score (never a
 * fabricated 0). Every step is guarded so the migration is safe to
 * re-run on partially migrated databases.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('assignments')) {
            $columns = [
                'grading_mode' => fn (Blueprint $t) => $t->string('grading_mode')->default('pass_fail'),
                'max_score' => fn (Blueprint $t) => $t->decimal('max_score', 6, 2)->default(100),
                'passing_score' => fn (Blueprint $t) => $t->decimal('passing_score', 6, 2)->default(50),
                'rubric' => fn (Blueprint $t) => $t->json('rubric')->nullable(),
            ];
            foreach ($columns as $name => $definition) {
                if (! Schema::hasColumn('assignments', $name)) {
                    Schema::table('assignments', $definition);
                }
            }
            // Legacy rows stay pass/fail on the fixed 100-point scale.
            DB::table('assignments')->whereNull('grading_mode')->update(['grading_mode' => 'pass_fail']);
            DB::table('assignments')->whereNull('max_score')->update(['max_score' => 100]);
            DB::table('assignments')->whereNull('passing_score')->update(['passing_score' => 50]);
        }

        if (Schema::hasTable('instructor_reviews')) {
            $columns = [
                'score' => fn (Blueprint $t) => $t->decimal('score', 6, 2)->nullable(),
                'max_score_snapshot' => fn (Blueprint $t) => $t->decimal('max_score_snapshot', 6, 2)->nullable(),
                'passing_score_snapshot' => fn (Blueprint $t) => $t->decimal('passing_score_snapshot', 6, 2)->nullable(),
                'rubric_snapshot' => fn (Blueprint $t) => $t->json('rubric_snapshot')->nullable(),
                'rubric_scores' => fn (Blueprint $t) => $t->json('rubric_scores')->nullable(),
                'override_reason' => fn (Blueprint $t) => $t->text('override_reason')->nullable(),
                'regrade_reason' => fn (Blueprint $t) => $t->text('regrade_reason')->nullable(),
                'is_regrade' => fn (Blueprint $t) => $t->boolean('is_regrade')->default(false),
                'review_version' => fn (Blueprint $t) => $t->unsignedInteger('review_version')->default(1),
                'idempotency_key' => fn (Blueprint $t) => $t->string('idempotency_key')->nullable(),
            ];
            foreach ($columns as $name => $definition) {
                if (! Schema::hasColumn('instructor_reviews', $name)) {
                    Schema::table('instructor_reviews', $definition);
                }
            }
            DB::table('instructor_reviews')->whereNull('is_regrade')->update(['is_regrade' => false]);
            DB::table('instructor_reviews')->whereNull('review_version')->update(['review_version' => 1]);
            // One review per instructor + submission + idempotency key;
            // null keys stay unrestricted (double-submit protection is
            // opt-in per request, the row lock covers the rest).
            $this->addIndexIfMissing('instructor_reviews', ['instructor_user_id', 'submission_id', 'idempotency_key'], unique: true, name: 'ir_idem_unique');
        }

        if (! Schema::hasTable('instructor_review_drafts')) {
            Schema::create('instructor_review_drafts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
                $table->foreignId('submission_id')->constrained()->cascadeOnDelete();
                $table->foreignId('instructor_user_id')->constrained('users')->cascadeOnDelete();
                $table->string('decision')->nullable();
                $table->text('feedback')->nullable();
                $table->decimal('score', 6, 2)->nullable();
                $table->json('rubric_scores')->nullable();
                $table->text('override_reason')->nullable();
                // Optimistic-lock version, incremented on every save.
                $table->unsignedInteger('version')->default(1);
                $table->timestamps();
                // A draft is private to its instructor: one per
                // instructor + submission, never shared.
                $table->unique(['instructor_user_id', 'submission_id'], 'ird_owner_unique');
                $table->index(['organization_id', 'submission_id'], 'ird_org_sub_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('instructor_review_drafts');

        if (Schema::hasTable('instructor_reviews')) {
            foreach (Schema::getIndexes('instructor_reviews') as $index) {
                if (($index['columns'] ?? []) === ['instructor_user_id', 'submission_id', 'idempotency_key']
                    && ! ($index['primary'] ?? false)) {
                    Schema::table('instructor_reviews', fn (Blueprint $t) => $t->dropUnique($index['name']));
                }
            }
            foreach (['idempotency_key', 'review_version', 'is_regrade', 'regrade_reason', 'override_reason', 'rubric_scores', 'rubric_snapshot', 'passing_score_snapshot', 'max_score_snapshot', 'score'] as $name) {
                if (Schema::hasColumn('instructor_reviews', $name)) {
                    Schema::table('instructor_reviews', fn (Blueprint $t) => $t->dropColumn($name));
                }
            }
        }

        if (Schema::hasTable('assignments')) {
            foreach (['rubric', 'passing_score', 'max_score', 'grading_mode'] as $name) {
                if (Schema::hasColumn('assignments', $name)) {
                    Schema::table('assignments', fn (Blueprint $t) => $t->dropColumn($name));
                }
            }
        }
    }

    /** Add an index only when no index already covers exactly these columns. */
    private function addIndexIfMissing(string $table, array $columns, bool $unique = false, ?string $name = null): void
    {
        foreach (Schema::getIndexes($table) as $index) {
            if (($index['columns'] ?? []) === $columns || ($name !== null && ($index['name'] ?? null) === $name)) {
                return;
            }
        }
        Schema::table($table, function (Blueprint $t) use ($columns, $unique, $name) {
            if ($unique) {
                $t->unique($columns, $name);
            } else {
                $t->index($columns, $name);
            }
        });
    }
};
