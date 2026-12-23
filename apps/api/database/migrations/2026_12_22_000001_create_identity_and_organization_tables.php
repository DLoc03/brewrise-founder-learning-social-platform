<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'locale')) {
                $table->string('locale', 10)->default('en');
            }
            if (! Schema::hasColumn('users', 'status')) {
                $table->string('status')->default('active');
            }
        });

        if (! Schema::hasTable('user_profiles')) Schema::create('user_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('headline')->nullable();
            $table->text('introduction')->nullable();
            $table->string('avatar_path')->nullable();
            $table->string('cover_path')->nullable();
            $table->json('section_visibility')->nullable();
            $table->timestamps();
        });

        if (! Schema::hasTable('role_profiles')) Schema::create('role_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role');
            $table->string('status')->default('active');
            $table->string('verification_status')->default('unverified');
            $table->string('current_gate')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'role']);
        });

        if (! Schema::hasTable('organizations')) Schema::create('organizations', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('status')->default('approved');
            $table->text('description')->nullable();
            $table->timestamps();
        });

        if (! Schema::hasTable('organization_members')) Schema::create('organization_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('membership_role');
            $table->string('status')->default('active');
            $table->timestamps();
            $table->unique(['organization_id', 'user_id', 'membership_role']);
        });

        if (! Schema::hasTable('platform_admins')) Schema::create('platform_admins', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('status')->default('active');
            $table->timestamps();
        });

        if (! Schema::hasTable('audit_logs')) Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->json('acting_context')->nullable();
            $table->string('action');
            $table->string('subject_type')->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->json('change_summary')->nullable();
            $table->string('reason')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('platform_admins');
        Schema::dropIfExists('organization_members');
        Schema::dropIfExists('organizations');
        Schema::dropIfExists('role_profiles');
        Schema::dropIfExists('user_profiles');
        if (Schema::hasTable('users')) {
            $columns = array_values(array_filter(['locale', 'status'],
                fn (string $c) => Schema::hasColumn('users', $c)));
            if ($columns !== []) {
                Schema::table('users', fn (Blueprint $table) => $table->dropColumn($columns));
            }
        }
    }
};
