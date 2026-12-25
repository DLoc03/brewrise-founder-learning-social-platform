<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A1 assignment management: lifecycle status, two-layer deadlines
 * (assignment default + per-cohort override), late policy, attempt cap,
 * soft deletes, and the applied deadline / late flag frozen on each
 * submission. Every step is guarded so the migration is safe to re-run
 * on partially migrated databases. Existing assignments default to
 * published so they never disappear from the learner page.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('assignments')) {
            $columns = [
                'status' => fn (Blueprint $t) => $t->string('status')->default('published'),
                'due_at' => fn (Blueprint $t) => $t->timestamp('due_at')->nullable(),
                'late_policy' => fn (Blueprint $t) => $t->string('late_policy')->default('allow_late'),
                'max_attempts' => fn (Blueprint $t) => $t->unsignedInteger('max_attempts')->nullable(),
                'created_by' => fn (Blueprint $t) => $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete(),
                'published_at' => fn (Blueprint $t) => $t->timestamp('published_at')->nullable(),
                'archived_at' => fn (Blueprint $t) => $t->timestamp('archived_at')->nullable(),
                'deleted_at' => fn (Blueprint $t) => $t->softDeletes(),
            ];
            foreach ($columns as $name => $definition) {
                if (! Schema::hasColumn('assignments', $name)) {
                    Schema::table('assignments', $definition);
                }
            }
        }

        if (! Schema::hasTable('cohort_assignment_deadlines')) {
            Schema::create('cohort_assignment_deadlines', function (Blueprint $table) {
                $table->id();
                $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
                $table->foreignId('cohort_id')->constrained()->cascadeOnDelete();
                $table->foreignId('assignment_id')->constrained()->cascadeOnDelete();
                $table->timestamp('due_at');
                $table->timestamps();
                $table->unique(['cohort_id', 'assignment_id']);
            });
        }

        if (Schema::hasTable('submissions')) {
            if (! Schema::hasColumn('submissions', 'applied_due_at')) {
                Schema::table('submissions', fn (Blueprint $t) => $t->timestamp('applied_due_at')->nullable());
            }
            if (! Schema::hasColumn('submissions', 'is_late')) {
                Schema::table('submissions', fn (Blueprint $t) => $t->boolean('is_late')->default(false));
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('cohort_assignment_deadlines');

        if (Schema::hasTable('submissions')) {
            foreach (['applied_due_at', 'is_late'] as $name) {
                if (Schema::hasColumn('submissions', $name)) {
                    Schema::table('submissions', fn (Blueprint $t) => $t->dropColumn($name));
                }
            }
        }

        if (Schema::hasTable('assignments')) {
            if (Schema::hasColumn('assignments', 'created_by')) {
                Schema::table('assignments', function (Blueprint $t) {
                    $t->dropConstrainedForeignId('created_by');
                });
            }
            foreach (['status', 'due_at', 'late_policy', 'max_attempts', 'published_at', 'archived_at', 'deleted_at'] as $name) {
                if (Schema::hasColumn('assignments', $name)) {
                    Schema::table('assignments', fn (Blueprint $t) => $t->dropColumn($name));
                }
            }
        }
    }
};
