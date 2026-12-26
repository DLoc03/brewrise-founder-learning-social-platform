<?php

use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\LearningPath;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->withHeaders(['Origin' => 'http://localhost:3003', 'Referer' => 'http://localhost:3003/en']);
});

/** Tenant with two modules, two lessons in module 1, one assignment per module. */
function makeGradingTenant(): array
{
    $organization = Organization::create(['name' => 'Anchor', 'slug' => 'anchor', 'status' => 'approved']);
    $path = LearningPath::create([
        'organization_id' => $organization->id, 'title' => 'Founder Path', 'slug' => 'founder-path',
        'status' => 'published', 'visibility' => 'public', 'attainable_gate' => 'founder_ready',
    ]);
    $module1 = $path->modules()->create(['organization_id' => $organization->id, 'title' => 'Module 1', 'sort_order' => 1]);
    $lesson1 = $module1->lessons()->create(['organization_id' => $organization->id, 'title' => 'Lesson 1', 'content' => 'C', 'sort_order' => 1]);
    $lesson2 = $module1->lessons()->create(['organization_id' => $organization->id, 'title' => 'Lesson 2', 'content' => 'C', 'sort_order' => 2]);
    $assignment1 = $module1->assignments()->create(['organization_id' => $organization->id, 'title' => 'Assignment 1', 'instructions' => 'Do it.', 'sort_order' => 1, 'required' => true]);
    $module2 = $path->modules()->create(['organization_id' => $organization->id, 'title' => 'Module 2', 'sort_order' => 2]);
    $lesson3 = $module2->lessons()->create(['organization_id' => $organization->id, 'title' => 'Lesson 3', 'content' => 'C', 'sort_order' => 1]);
    $cohort = Cohort::create(['organization_id' => $organization->id, 'learning_path_id' => $path->id, 'name' => 'Cohort 1', 'slug' => 'cohort-1', 'status' => 'open']);

    $instructor = User::create(['name' => 'Instructor', 'email' => 'instructor@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $instructor->profile()->create([]);
    $instructor->roleProfiles()->create(['role' => 'instructor', 'status' => 'active', 'verification_status' => 'confirmed']);
    $instructor->organizationMemberships()->create(['organization_id' => $organization->id, 'membership_role' => 'instructor', 'status' => 'active']);
    $cohort->instructors()->create(['organization_id' => $organization->id, 'user_id' => $instructor->id]);

    $learner = User::create(['name' => 'Learner One', 'email' => 'learner@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $learner->profile()->create([]);
    $learner->roleProfiles()->create(['role' => 'learner', 'status' => 'active', 'current_gate' => 'starting']);
    $enrollment = Enrollment::create(['organization_id' => $organization->id, 'cohort_id' => $cohort->id, 'user_id' => $learner->id, 'status' => 'active', 'enrolled_at' => now()]);

    return compact('organization', 'path', 'module1', 'lesson1', 'lesson2', 'lesson3', 'assignment1', 'cohort', 'instructor', 'learner', 'enrollment');
}

it('locks later lessons until the current lesson is completed, server-side', function () {
    $t = makeGradingTenant();
    $this->actingAs($t['learner']);

    // Lesson 2 and 3 locked; assignment locked until module lessons done.
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson2']->id}/complete")->assertUnprocessable();
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment1']->id}/submit", ['content' => 'Evidence long enough here.'])->assertUnprocessable();

    $mine = $this->getJson('/api/learning/my')->assertOk();
    expect($mine->json('enrollments.0.locked_lesson_ids'))->toContain($t['lesson2']->id, $t['lesson3']->id)
        ->not->toContain($t['lesson1']->id);

    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson1']->id}/complete")->assertOk();
    // Completed lesson revisitable, next unlocked, lesson 3 still locked.
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson1']->id}/complete")->assertOk();
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson3']->id}/complete")->assertUnprocessable();
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson2']->id}/complete")->assertOk();
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment1']->id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertCreated();
});

it('validates submission content with field errors', function () {
    $t = makeGradingTenant();
    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson1']->id}/complete")->assertOk();
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/lessons/{$t['lesson2']->id}/complete")->assertOk();
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment1']->id}/submit", ['content' => 'short'])
        ->assertUnprocessable()->assertJsonValidationErrors('content');
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment1']->id}/submit", [])
        ->assertUnprocessable()->assertJsonValidationErrors('content');
});

it('serves a global grading queue with tabs, filters, current attempt only, oldest first', function () {
    $t = makeGradingTenant();
    $mk = fn (int $version, string $status, string $at) => $t['enrollment']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment1']->id,
        'user_id' => $t['learner']->id, 'version' => $version, 'content' => "Attempt {$version}",
        'status' => $status, 'submitted_at' => $at,
    ]);
    $old = $mk(1, 'revision_requested', '2026-12-20 09:00:00');
    $current = $mk(2, 'submitted', '2026-12-22 09:00:00');

    $this->actingAs($t['instructor'])
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $t['organization']->id, 'membership_role' => 'instructor'])
        ->assertOk();

    // Default pending tab: only the current attempt, counts present.
    $queue = $this->getJson('/api/instructor/submissions')->assertOk();
    expect(collect($queue->json('submissions'))->pluck('id')->all())->toBe([$current->id]);
    $queue->assertJsonPath('counts.pending', 1)->assertJsonPath('counts.all', 1)
        ->assertJsonPath('submissions.0.assignment.module.title', 'Module 1')
        ->assertJsonPath('submissions.0.enrollment.cohort.learning_path.title', 'Founder Path')
        ->assertJsonPath('courses.0.id', $t['path']->id);

    // Filters: course, assignment, search hit and miss.
    $this->getJson("/api/instructor/submissions?status=all&course_id={$t['path']->id}&assignment_id={$t['assignment1']->id}&search=Learner")
        ->assertOk()->assertJsonCount(1, 'submissions');
    $this->getJson('/api/instructor/submissions?search=nobody')->assertOk()->assertJsonCount(0, 'submissions');
    $this->getJson('/api/instructor/submissions?status=approved')->assertOk()->assertJsonCount(0, 'submissions');

    // Revision requires feedback as a field error; stale attempt cannot be reviewed.
    $this->postJson("/api/instructor/submissions/{$current->id}/review", ['decision' => 'revision_requested', 'feedback' => ''])
        ->assertUnprocessable()->assertJsonValidationErrors('feedback');
    $this->postJson("/api/instructor/submissions/{$old->id}/review", ['decision' => 'approved'])
        ->assertUnprocessable();
    $this->postJson("/api/instructor/submissions/{$current->id}/review", ['decision' => 'revision_requested', 'feedback' => 'Add quotes.'])
        ->assertOk()->assertJsonPath('submission.status', 'revision_requested');
    // Reviewed submission leaves pending, appears under revision tab.
    $this->getJson('/api/instructor/submissions')->assertOk()->assertJsonCount(0, 'submissions');
    $this->getJson('/api/instructor/submissions?status=revision_requested')->assertOk()->assertJsonCount(1, 'submissions');
});

it('includes instructions and attempt history in the queue and lets org admins view only', function () {
    $t = makeGradingTenant();
    $old = $t['enrollment']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment1']->id,
        'user_id' => $t['learner']->id, 'version' => 1, 'content' => 'First attempt.',
        'status' => 'revision_requested', 'submitted_at' => now()->subDays(2),
    ]);
    $old->reviews()->create([
        'organization_id' => $t['organization']->id,
        'instructor_user_id' => $t['instructor']->id,
        'decision' => 'revision_requested', 'feedback' => 'Add quotes.',
    ]);
    $current = $t['enrollment']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment1']->id,
        'user_id' => $t['learner']->id, 'version' => 2, 'content' => 'Revised attempt.',
        'status' => 'submitted', 'submitted_at' => now(),
    ]);

    $this->actingAs($t['instructor'])
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $t['organization']->id, 'membership_role' => 'instructor'])
        ->assertOk();
    $queue = $this->getJson('/api/instructor/submissions')->assertOk()
        ->assertJsonPath('can_manage', true)
        ->assertJsonPath('submissions.0.id', $current->id)
        ->assertJsonPath('submissions.0.assignment.instructions', 'Do it.')
        ->assertJsonPath('submissions.0.attempts_used', 2)
        ->assertJsonPath('submissions.0.can_grade', true)
        ->assertJsonCount(2, 'submissions.0.attempt_history')
        ->assertJsonPath('submissions.0.attempt_history.0.id', $old->id)
        ->assertJsonPath('submissions.0.attempt_history.0.reviews.0.feedback', 'Add quotes.')
        ->assertJsonPath('submissions.0.attempt_history.0.reviews.0.instructor.name', 'Instructor')
        ->assertJsonPath('submissions.0.attempt_history.1.id', $current->id);

    // Organization admin: whole-organization queue, view-only.
    $orgAdmin = User::create(['name' => 'Org Admin', 'email' => 'admin@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $orgAdmin->profile()->create([]);
    $orgAdmin->roleProfiles()->create(['role' => 'organization_admin', 'status' => 'active', 'verification_status' => 'confirmed']);
    $orgAdmin->organizationMemberships()->create(['organization_id' => $t['organization']->id, 'membership_role' => 'organization_admin', 'status' => 'active']);
    $this->actingAs($orgAdmin)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $t['organization']->id, 'membership_role' => 'organization_admin'])
        ->assertOk();
    $this->getJson('/api/instructor/submissions')->assertOk()
        ->assertJsonPath('can_manage', false)
        ->assertJsonPath('counts.pending', 1)
        ->assertJsonPath('submissions.0.can_grade', false)
        ->assertJsonPath('submissions.0.assignment.instructions', 'Do it.');
    $this->postJson("/api/instructor/submissions/{$current->id}/review", ['decision' => 'approved'])
        ->assertForbidden();
});
