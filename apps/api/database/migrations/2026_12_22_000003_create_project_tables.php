<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (! Schema::hasTable('projects')) Schema::create('projects', function (Blueprint $t) {
            $t->id();
            $t->foreignId('organization_id')->nullable()->constrained()->nullOnDelete();
            $t->string('name'); $t->string('slug')->unique();
            $t->text('summary')->nullable(); $t->text('problem')->nullable();
            $t->text('target_customer')->nullable(); $t->text('solution')->nullable();
            $t->text('business_model')->nullable(); $t->string('funding_ask')->nullable();
            $t->string('visibility')->default('private');
            $t->string('stage')->default('building');
            $t->string('pitch_status')->default('draft');
            $t->string('brewbase_workspace_url')->nullable();
            $t->timestamps();
        });
        if (! Schema::hasTable('project_members')) Schema::create('project_members', function (Blueprint $t) {
            $t->id(); $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('role')->default('founder'); $t->string('status')->default('active');
            $t->timestamps(); $t->unique(['project_id','user_id']);
        });
        if (! Schema::hasTable('project_mentors')) Schema::create('project_mentors', function (Blueprint $t) {
            $t->id(); $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('mentor_user_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('status')->default('invited'); $t->text('scope')->nullable();
            $t->timestamps(); $t->unique(['project_id','mentor_user_id']);
        });
        if (! Schema::hasTable('project_feedback')) Schema::create('project_feedback', function (Blueprint $t) {
            $t->id(); $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('author_user_id')->constrained('users')->cascadeOnDelete();
            $t->string('author_role')->default('mentor');
            $t->string('kind'); $t->text('body');
            $t->string('status')->default('open');
            $t->foreignId('resolved_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('resolved_at')->nullable(); $t->timestamps();
        });
        if (! Schema::hasTable('gate_definitions')) Schema::create('gate_definitions', function (Blueprint $t) {
            $t->id(); $t->string('key')->unique(); $t->string('name');
            $t->text('unlock')->nullable(); $t->timestamps();
        });
        if (! Schema::hasTable('gate_criteria')) Schema::create('gate_criteria', function (Blueprint $t) {
            $t->id(); $t->foreignId('gate_definition_id')->constrained()->cascadeOnDelete();
            $t->string('key'); $t->string('title'); $t->unsignedInteger('sort_order')->default(0);
            $t->timestamps(); $t->unique(['gate_definition_id','key']);
        });
        if (! Schema::hasTable('gate_evaluations')) Schema::create('gate_evaluations', function (Blueprint $t) {
            $t->id(); $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('gate_definition_id')->constrained()->cascadeOnDelete();
            $t->string('result'); $t->json('criteria_results');
            $t->foreignId('evaluated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('evaluated_at')->nullable(); $t->timestamps();
        });
        if (! Schema::hasColumn('evidence_items', 'project_id')) {
            Schema::table('evidence_items', function (Blueprint $t) {
                $t->foreignId('project_id')->nullable()->after('organization_id')->constrained()->cascadeOnDelete();
            });
        }
        if (! Schema::hasColumn('evidence_items', 'description')) {
            Schema::table('evidence_items', function (Blueprint $t) {
                $t->text('description')->nullable()->after('title');
            });
        }
        if (! Schema::hasIndex('evidence_items', 'evidence_items_user_id_index')) {
            Schema::table('evidence_items', function (Blueprint $t) {
                $t->index('user_id');
            });
        }
        if (Schema::hasIndex('evidence_items', 'evidence_items_user_id_kind_subject_type_subject_id_unique')) {
            Schema::table('evidence_items', function (Blueprint $t) {
                $t->dropUnique(['user_id','kind','subject_type','subject_id']);
            });
        }
        if (! Schema::hasIndex('evidence_items', 'evidence_items_user_id_kind_subject_type_subject_id_index')) {
            Schema::table('evidence_items', function (Blueprint $t) {
                $t->index(['user_id','kind','subject_type','subject_id']);
            });
        }
    }
    public function down(): void {
        if (Schema::hasTable('evidence_items')) {
            if (Schema::hasColumn('evidence_items', 'project_id')) {
                Schema::table('evidence_items', fn (Blueprint $t) => $t->dropForeign(['project_id']));
            }
            $columns = array_values(array_filter(['project_id', 'description'],
                fn (string $c) => Schema::hasColumn('evidence_items', $c)));
            if ($columns !== []) {
                Schema::table('evidence_items', fn (Blueprint $t) => $t->dropColumn($columns));
            }
        }
        Schema::dropIfExists('gate_evaluations'); Schema::dropIfExists('gate_criteria');
        Schema::dropIfExists('gate_definitions'); Schema::dropIfExists('project_feedback');
        Schema::dropIfExists('project_mentors'); Schema::dropIfExists('project_members');
        Schema::dropIfExists('projects');
    }
};
