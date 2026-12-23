<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (! Schema::hasTable('investor_connections')) Schema::create('investor_connections', function (Blueprint $t) {
            $t->id();
            $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('investor_user_id')->constrained('users')->cascadeOnDelete();
            $t->string('status')->default('pending');
            $t->text('message')->nullable();
            $t->foreignId('responded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('responded_at')->nullable();
            $t->timestamps();
            $t->unique(['project_id','investor_user_id']);
        });
        if (! Schema::hasTable('investment_commitments')) Schema::create('investment_commitments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('investor_connection_id')->constrained()->cascadeOnDelete();
            $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('investor_user_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('proposed_by_user_id')->constrained('users')->cascadeOnDelete();
            $t->decimal('amount', 15, 2);
            $t->string('currency', 3)->default('USD');
            $t->string('type')->default('equity');
            $t->text('note')->nullable();
            $t->string('status')->default('proposed');
            $t->timestamp('investor_confirmed_at')->nullable();
            $t->timestamp('founder_confirmed_at')->nullable();
            $t->foreignId('founder_confirmed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('confirmed_at')->nullable();
            $t->timestamps();
        });
        if (! Schema::hasTable('connection_events')) Schema::create('connection_events', function (Blueprint $t) {
            $t->id();
            $t->string('subject_type');
            $t->unsignedBigInteger('subject_id');
            $t->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('from_status')->nullable();
            $t->string('to_status');
            $t->text('note')->nullable();
            $t->timestamps();
            $t->index(['subject_type','subject_id']);
        });
        if (! Schema::hasTable('user_notifications')) Schema::create('user_notifications', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('type');
            $t->string('title');
            $t->text('body')->nullable();
            $t->string('subject_type')->nullable();
            $t->unsignedBigInteger('subject_id')->nullable();
            $t->timestamp('read_at')->nullable();
            $t->timestamps();
        });
    }
    public function down(): void {
        Schema::dropIfExists('user_notifications');
        Schema::dropIfExists('connection_events');
        Schema::dropIfExists('investment_commitments');
        Schema::dropIfExists('investor_connections');
    }
};
