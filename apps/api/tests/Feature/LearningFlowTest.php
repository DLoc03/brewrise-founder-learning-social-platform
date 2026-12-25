<?php

use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\LearningPath;
use App\Models\Organization;
use App\Models\Submission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->withHeaders(['Origin' => 'http://localhost:3003', 'Referer' => 'http://localhost:3003/en']);
});

/** Build one tenant with a path, cohort, instructor, and learner. */
function makeTenant(string $slug): array
{
    $organization = Organization::create(['name' => $slug, 'slug' => $slug, 'status' => 'approved']);
    $path = LearningPath::create([
        'organization_id' => $organization->id, 'title' => 'Founder Path', 'slug' => 'founder-path',
        'status' => 'published', 'visibility' => 'public', 'attainable_gate' => 'founder_ready',
    ]);
    $module = $path->modules()->create(['organization_id' => $organization->id, 'title' => 'Module 1', 'sort_order' => 1]);
    $lesson = $module->lessons()->create(['organization_id' => $organization->id, 'title' => 'Lesson 1', 'content' => 'Content', 'sort_order' => 1]);
    $assignment = $module->assignments()->create([
        'organization_id' => $organization->id, 'title' => 'Assignment 1',
        'instructions' => 'Submit evidence.', 'sort_order' => 1, 'required' => true,
    ]);
    $cohort = Cohort::create([
        'organization_id' => $organization->id, 'learning_path_id' => $path->id,
        'name' => 'Cohort 1', 'slug' => 'cohort-1', 'status' => 'open',
    ]);

    $instructor = User::create(['name' => 'Instructor', 'email' => "instructor-{$slug}@brewrise.test", 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $instructor->profile()->create([]);
    $instructor->roleProfiles()->create(['role' => 'instructor', 'status' => 'active', 'verification_status' => 'confirmed']);
    $instructor->organizationMemberships()->create(['organization_id' => $organization->id, 'membership_role' => 'instructor', 'status' => 'active']);
    $cohort->instructors()->create(['organization_id' => $organization->id, 'user_id' => $instructor->id]);

    $learner = User::create(['name' => 'Learner', 'email' => "learner-{$slug}@brewrise.test", 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $learner->profile()->create([]);
    $learner->roleProfiles()->create(['role' => 'learner', 'status' => 'active', 'current_gate' => 'starting']);

    return compact('organization', 'path', 'module', 'lesson', 'assignment', 'cohort', 'instructor', 'learner');
}

it('lists public learning paths for guests and blocks guests from learner endpoints', function () {
    $tenant = makeTenant('anchor');

    $this->getJson('/api/learning-paths')->assertOk()
        ->assertJsonPath('learning_paths.0.slug', 'founder-path');
    $this->getJson("/api/learning-paths/{$tenant['path']->id}")->assertOk()
        ->assertJsonPath('learning_path.modules.0.lessons.0.title', 'Lesson 1');

    $this->getJson('/api/learning/my')->assertUnauthorized();
    $this->postJson("/api/cohorts/{$tenant['cohort']->id}/enroll")->assertUnauthorized();
    $this->getJson('/api/instructor/submissions')->assertUnauthorized();
});

it('enrolls a learner, completes lessons, and submits versioned assignments', function () {
    $tenant = makeTenant('anchor');

    $response = $this->actingAs($tenant['learner'])
        ->postJson("/api/cohorts/{$tenant['cohort']->id}/enroll")
        ->assertCreated();
    $enrollmentId = $response->json('enrollment.id');

    $this->postJson("/api/enrollments/{$enrollmentId}/lessons/{$tenant['lesson']->id}/complete")
        ->assertOk()
        ->assertJsonPath('progress.lessons_completed', 1)
        ->assertJsonPath('progress.next_missing.kind', 'assignment');

    $this->postJson("/api/enrollments/{$enrollmentId}/assignments/{$tenant['assignment']->id}/submit", [
        'content' => 'First version of the assignment evidence.',
    ])->assertCreated()->assertJsonPath('submission.version', 1);

    $this->postJson("/api/enrollments/{$enrollmentId}/assignments/{$tenant['assignment']->id}/submit", [
        'content' => 'Second version with stronger evidence included.',
    ])->assertCreated()->assertJsonPath('submission.version', 2);

    $this->getJson('/api/learning/my')->assertOk()
        ->assertJsonPath('enrollments.0.progress.percent', 50);
});

it('lets the cohort instructor review and records evidence on approval', function () {
    $tenant = makeTenant('anchor');
    $enrollment = Enrollment::create([
        'organization_id' => $tenant['organization']->id, 'cohort_id' => $tenant['cohort']->id,
        'user_id' => $tenant['learner']->id, 'status' => 'active', 'enrolled_at' => now(),
    ]);
    $enrollment->lessonProgress()->create([
        'organization_id' => $tenant['organization']->id, 'lesson_id' => $tenant['lesson']->id,
        'user_id' => $tenant['learner']->id, 'status' => 'completed', 'completed_at' => now(),
    ]);
    $submission = $enrollment->submissions()->create([
        'organization_id' => $tenant['organization']->id, 'assignment_id' => $tenant['assignment']->id,
        'user_id' => $tenant['learner']->id, 'version' => 1,
        'content' => 'Assignment evidence ready for review.', 'status' => 'submitted', 'submitted_at' => now(),
    ]);

    $this->actingAs($tenant['instructor'])
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $tenant['organization']->id, 'membership_role' => 'instructor'])
        ->assertOk();

    $this->getJson('/api/instructor/submissions')->assertOk()
        ->assertJsonPath('submissions.0.id', $submission->id);

    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'feedback' => 'Add customer quotes.',
    ])->assertOk()->assertJsonPath('submission.status', 'revision_requested');

    // Learner resubmits a new attempt after revision; history is kept.
    $this->actingAs($tenant['learner'])
        ->postJson("/api/enrollments/{$enrollment->id}/assignments/{$tenant['assignment']->id}/submit", [
            'content' => 'Revised evidence with customer quotes included.',
        ])->assertCreated()->assertJsonPath('submission.version', 2);
    $resubmitted = $enrollment->submissions()->orderByDesc('version')->first();
    expect($enrollment->submissions()->count())->toBe(2);

    $this->actingAs($tenant['instructor'])
        ->postJson("/api/instructor/submissions/{$resubmitted->id}/review", [
            'decision' => 'approved', 'feedback' => 'Evidence is convincing.',
        ])->assertOk()
        ->assertJsonPath('submission.status', 'approved')
        ->assertJsonPath('progress.completed', true);

    $this->assertDatabaseHas('evidence_items', [
        'user_id' => $tenant['learner']->id, 'kind' => 'assignment_approved',
        'trust_label' => 'confirmed_by_related_party',
    ]);
    $this->assertDatabaseHas('evidence_items', [
        'user_id' => $tenant['learner']->id, 'kind' => 'learning_path_completed',
        'trust_label' => 'system_recorded',
    ]);
    $this->assertDatabaseHas('enrollments', ['id' => $enrollment->id, 'status' => 'completed']);
});

it('blocks cross-tenant instructor review and learner access to other enrollments', function () {
    $anchor = makeTenant('anchor');
    $second = makeTenant('second');

    $secondEnrollment = Enrollment::create([
        'organization_id' => $second['organization']->id, 'cohort_id' => $second['cohort']->id,
        'user_id' => $second['learner']->id, 'status' => 'active', 'enrolled_at' => now(),
    ]);
    $secondSubmission = $secondEnrollment->submissions()->create([
        'organization_id' => $second['organization']->id, 'assignment_id' => $second['assignment']->id,
        'user_id' => $second['learner']->id, 'version' => 1,
        'content' => 'Second tenant assignment evidence.', 'status' => 'submitted', 'submitted_at' => now(),
    ]);

    // Instructor of tenant A, acting in tenant A context, cannot review tenant B work.
    $this->actingAs($anchor['instructor'])
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $anchor['organization']->id, 'membership_role' => 'instructor'])
        ->assertOk();
    $this->postJson("/api/instructor/submissions/{$secondSubmission->id}/review", ['decision' => 'approved'])
        ->assertForbidden();
    $this->getJson('/api/instructor/submissions')->assertOk()
        ->assertJsonCount(0, 'submissions');

    // Learner of tenant A cannot read or act on tenant B enrollment.
    $this->actingAs($anchor['learner']);
    $this->getJson("/api/enrollments/{$secondEnrollment->id}")->assertForbidden();
    $this->postJson("/api/enrollments/{$secondEnrollment->id}/lessons/{$second['lesson']->id}/complete")->assertForbidden();
    $this->postJson("/api/enrollments/{$secondEnrollment->id}/assignments/{$second['assignment']->id}/submit", [
        'content' => 'Attempted cross-tenant submission content.',
    ])->assertForbidden();

    $this->assertSame('submitted', Submission::find($secondSubmission->id)->status);
});
