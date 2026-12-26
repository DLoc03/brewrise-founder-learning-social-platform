<?php

use App\Models\Assignment;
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

/** Tenant: one module/lesson/published assignment, instructor, org admin, two learners. */
function makeA1Tenant(string $suffix = ''): array
{
    $organization = Organization::create(['name' => 'Anchor'.$suffix, 'slug' => 'anchor'.$suffix, 'status' => 'approved']);
    $path = LearningPath::create([
        'organization_id' => $organization->id, 'title' => 'Founder Path'.$suffix, 'slug' => 'founder-path'.$suffix,
        'status' => 'published', 'visibility' => 'public', 'attainable_gate' => 'founder_ready',
    ]);
    $module = $path->modules()->create(['organization_id' => $organization->id, 'title' => 'Module 1', 'sort_order' => 1]);
    $lesson = $module->lessons()->create(['organization_id' => $organization->id, 'title' => 'Lesson 1', 'content' => 'C', 'sort_order' => 1]);
    $assignment = $module->assignments()->create([
        'organization_id' => $organization->id, 'title' => 'Assignment 1', 'instructions' => 'Do it.',
        'sort_order' => 1, 'required' => true, 'status' => 'published',
    ]);
    $cohort = Cohort::create(['organization_id' => $organization->id, 'learning_path_id' => $path->id, 'name' => 'Cohort 1', 'slug' => 'cohort-1'.$suffix, 'status' => 'open']);

    $mkUser = function (string $name, string $email, string $role) use ($organization) {
        $user = User::create(['name' => $name, 'email' => $email, 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
        $user->profile()->create([]);
        $user->roleProfiles()->create(['role' => $role, 'status' => 'active', 'verification_status' => 'confirmed', 'current_gate' => 'starting']);
        if (in_array($role, ['instructor', 'organization_admin'], true)) {
            $user->organizationMemberships()->create(['organization_id' => $organization->id, 'membership_role' => $role, 'status' => 'active']);
        }

        return $user;
    };

    $instructor = $mkUser('Instructor', 'instructor'.$suffix.'@brewrise.test', 'instructor');
    $cohort->instructors()->create(['organization_id' => $organization->id, 'user_id' => $instructor->id]);
    $orgAdmin = $mkUser('Org Admin', 'admin'.$suffix.'@brewrise.test', 'organization_admin');
    $learner = $mkUser('Learner One', 'learner'.$suffix.'@brewrise.test', 'learner');
    $learner2 = $mkUser('Learner Two', 'learner2'.$suffix.'@brewrise.test', 'learner');
    $enrollment = Enrollment::create(['organization_id' => $organization->id, 'cohort_id' => $cohort->id, 'user_id' => $learner->id, 'status' => 'active', 'enrolled_at' => now()]);
    $enrollment2 = Enrollment::create(['organization_id' => $organization->id, 'cohort_id' => $cohort->id, 'user_id' => $learner2->id, 'status' => 'active', 'enrolled_at' => now()]);

    return compact('organization', 'path', 'module', 'lesson', 'assignment', 'cohort', 'instructor', 'orgAdmin', 'learner', 'learner2', 'enrollment', 'enrollment2');
}

function a1ActAs($case, User $user, Organization $organization, string $role): void
{
    $case->actingAs($user)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $organization->id, 'membership_role' => $role])
        ->assertOk();
}

function a1CompleteLesson(array $t): void
{
    $t['enrollment']->lessonProgress()->create([
        'organization_id' => $t['organization']->id, 'lesson_id' => $t['lesson']->id,
        'user_id' => $t['learner']->id, 'status' => 'completed', 'completed_at' => now(),
    ]);
}

it('runs the draft publish archive reopen lifecycle and hides drafts from learners', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $created = $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'New Brief', 'instructions' => 'Write it.',
        'required' => true, 'due_at' => now()->addDays(7)->toIso8601String(), 'late_policy' => 'allow_late', 'max_attempts' => 3,
    ])->assertCreated()
        ->assertJsonPath('assignment.status', 'draft')
        ->assertJsonPath('assignment.created_by', $t['instructor']->id)
        ->assertJsonPath('assignment.submissions_count', 0)
        ->assertJsonPath('assignment.learners_not_submitted_count', 2);
    $id = $created->json('assignment.id');

    // Draft is invisible and not submittable for learners.
    $this->actingAs($t['learner']);
    $mine = $this->getJson('/api/learning/my')->assertOk();
    $visibleIds = collect($mine->json('enrollments.0.cohort.learning_path.modules'))->flatMap(fn ($m) => collect($m['assignments'])->pluck('id'));
    expect($visibleIds)->not->toContain($id)->toContain($t['assignment']->id);
    expect(collect($mine->json('enrollments.0.cohort_learners'))->pluck('name')->all())
        ->toContain('Learner One', 'Learner Two');
    expect($mine->json('enrollments.0.cohort_learners.0'))->not->toHaveKey('email');
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertUnprocessable();

    // Edit + publish; learner now sees it with deadline/attempt fields.
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->patchJson("/api/instructor/assignments/{$id}", ['title' => 'New Brief v2'])->assertOk()
        ->assertJsonPath('assignment.title', 'New Brief v2');
    $this->postJson("/api/instructor/assignments/{$id}/publish")->assertOk()
        ->assertJsonPath('assignment.status', 'published');
    $this->postJson("/api/instructor/assignments/{$id}/publish")->assertUnprocessable();

    $this->actingAs($t['learner']);
    $mine = $this->getJson('/api/learning/my')->assertOk();
    $row = collect($mine->json('enrollments.0.cohort.learning_path.modules'))
        ->flatMap(fn ($m) => $m['assignments'])->firstWhere('id', $id);
    expect($row['status'])->toBe('published')
        ->and($row['applied_due_at'])->not->toBeNull()
        ->and($row['attempts_used'])->toBe(0)
        ->and($row['attempts_left'])->toBe(3)
        ->and($row['late_policy'])->toBe('allow_late')
        ->and($row['required'])->toBeTrue();

    // Archive before any submission: reopen goes back to draft.
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/assignments/{$id}/archive")->assertOk()
        ->assertJsonPath('assignment.status', 'archived');
    $this->postJson("/api/instructor/assignments/{$id}/reopen")->assertOk()
        ->assertJsonPath('assignment.status', 'draft');
    $this->postJson("/api/instructor/assignments/{$id}/publish")->assertOk();

    // Submit, then required/module lock, delete refused, archive blocks
    // new submissions, reopen with submissions returns to published.
    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertCreated()->assertJsonPath('submission.is_late', false);

    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->patchJson("/api/instructor/assignments/{$id}", ['required' => false])
        ->assertUnprocessable()->assertJsonValidationErrors('required');
    $this->patchJson("/api/instructor/assignments/{$id}", ['due_at' => now()->addDays(14)->toIso8601String()])
        ->assertOk();
    $this->deleteJson("/api/instructor/assignments/{$id}")->assertUnprocessable();
    $this->postJson("/api/instructor/assignments/{$id}/archive")->assertOk();

    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertUnprocessable();

    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/assignments/{$id}/reopen")->assertOk()
        ->assertJsonPath('assignment.status', 'published');

    // A submission-free draft can be soft-deleted and leaves the list.
    $draftId = $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Throwaway', 'instructions' => 'x',
    ])->assertCreated()->json('assignment.id');
    $this->deleteJson("/api/instructor/assignments/{$draftId}")->assertOk()->assertJsonPath('deleted', true);
    $this->assertSoftDeleted('assignments', ['id' => $draftId]);
    $list = $this->getJson('/api/instructor/assignments')->assertOk();
    expect(collect($list->json('assignments'))->pluck('id'))->not->toContain($draftId)->toContain($id);
    $listed = collect($list->json('assignments'))->firstWhere('id', $id);
    expect($listed['submissions_count'])->toBe(1)
        ->and($listed['module']['learning_path']['id'])->toBe($t['path']->id)
        ->and($listed['cohorts'][0]['id'])->toBe($t['cohort']->id);
});

it('lets organization admins view but never write assignments', function () {
    $t = makeA1Tenant();
    a1ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');

    $this->getJson('/api/instructor/assignments')->assertOk()->assertJsonCount(1, 'assignments');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners")->assertOk();

    $this->postJson('/api/instructor/assignments', ['path_module_id' => $t['module']->id, 'title' => 'Nope'])->assertForbidden();
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['title' => 'Nope'])->assertForbidden();
    $this->postJson("/api/instructor/assignments/{$t['assignment']->id}/archive")->assertForbidden();
    $this->deleteJson("/api/instructor/assignments/{$t['assignment']->id}")->assertForbidden();
    $this->putJson("/api/instructor/assignments/{$t['assignment']->id}/cohort-deadlines/{$t['cohort']->id}", ['due_at' => null])->assertForbidden();
});

it('isolates assignments across organizations', function () {
    $t = makeA1Tenant();
    $other = makeA1Tenant('-other');
    a1ActAs($this, $other['instructor'], $other['organization'], 'instructor');

    $list = $this->getJson('/api/instructor/assignments')->assertOk();
    expect(collect($list->json('assignments'))->pluck('id'))->not->toContain($t['assignment']->id);

    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['title' => 'Hijack'])->assertForbidden();
    $this->postJson("/api/instructor/assignments/{$t['assignment']->id}/archive")->assertForbidden();
    $this->deleteJson("/api/instructor/assignments/{$t['assignment']->id}")->assertForbidden();
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners")->assertNotFound();
    $this->postJson('/api/instructor/assignments', ['path_module_id' => $t['module']->id, 'title' => 'Hijack'])->assertForbidden();
    expect(Assignment::find($t['assignment']->id)->title)->toBe('Assignment 1');
});

it('flags late submissions under allow_late and blocks them under lock_after_due', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    $past = now()->subDay()->startOfSecond();
    $t['assignment']->update(['due_at' => $past, 'late_policy' => 'allow_late']);
    $locked = $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Locked', 'instructions' => 'x',
        'sort_order' => 2, 'required' => false, 'status' => 'published',
        'due_at' => $past, 'late_policy' => 'lock_after_due',
    ]);

    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Late but allowed evidence.'])
        ->assertCreated()
        ->assertJsonPath('submission.is_late', true)
        ->assertJsonPath('submission.applied_due_at', $past->toJSON());
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$locked->id}/submit", ['content' => 'Too late evidence here.'])
        ->assertUnprocessable();
});

it('applies per-cohort deadline overrides over the assignment default', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    $default = now()->addDays(7)->startOfSecond();
    $override = now()->subDay()->startOfSecond();
    $t['assignment']->update(['due_at' => $default, 'late_policy' => 'allow_late']);

    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->putJson("/api/instructor/assignments/{$t['assignment']->id}/cohort-deadlines/{$t['cohort']->id}", [
        'due_at' => $override->toIso8601String(),
    ])->assertOk()->assertJsonPath('applied_due_at', $override->toJSON());

    // Cohort of another path in the same organization is refused.
    $otherPath = LearningPath::create([
        'organization_id' => $t['organization']->id, 'title' => 'Other', 'slug' => 'other-path',
        'status' => 'published', 'visibility' => 'public',
    ]);
    $otherCohort = Cohort::create(['organization_id' => $t['organization']->id, 'learning_path_id' => $otherPath->id, 'name' => 'Other Cohort', 'slug' => 'other-cohort', 'status' => 'open']);
    $this->putJson("/api/instructor/assignments/{$t['assignment']->id}/cohort-deadlines/{$otherCohort->id}", [
        'due_at' => $override->toIso8601String(),
    ])->assertUnprocessable();

    // Override makes the submission late even though the default is future.
    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertCreated()
        ->assertJsonPath('submission.is_late', true)
        ->assertJsonPath('submission.applied_due_at', $override->toJSON());

    // Clearing the override restores the default for future submissions.
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->putJson("/api/instructor/assignments/{$t['assignment']->id}/cohort-deadlines/{$t['cohort']->id}", ['due_at' => null])
        ->assertOk()
        ->assertJsonPath('cohort_deadline', null)
        ->assertJsonPath('applied_due_at', $default->toJSON());
});

it('enforces max attempts and grants one more per revision request', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    $t['assignment']->update(['max_attempts' => 1]);

    $this->actingAs($t['learner']);
    $submissionId = $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'First attempt evidence.'])
        ->assertCreated()->json('submission.id');
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Second attempt evidence.'])
        ->assertUnprocessable();

    // Instructor asks for a revision: exactly one extra attempt is granted.
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/submissions/{$submissionId}/review", ['decision' => 'revision_requested', 'feedback' => 'Add quotes.'])
        ->assertOk();

    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Revised attempt evidence.'])
        ->assertCreated()->assertJsonPath('submission.version', 2);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Third attempt evidence.'])
        ->assertUnprocessable();

    $mine = $this->getJson('/api/learning/my')->assertOk();
    $row = collect($mine->json('enrollments.0.cohort.learning_path.modules'))
        ->flatMap(fn ($m) => $m['assignments'])->firstWhere('id', $t['assignment']->id);
    expect($row['attempts_used'])->toBe(2)->and($row['attempts_left'])->toBe(0);
});

it('lists submitted and not-submitted learners with search and filters', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertCreated();
    // Completed enrollment stays visible, flagged.
    $t['enrollment2']->update(['status' => 'completed', 'completed_at' => now()]);

    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $all = $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners")->assertOk()
        ->assertJsonPath('counts.submitted', 1)
        ->assertJsonPath('counts.not_submitted', 1)
        ->assertJsonPath('counts.total', 2);
    $submitted = collect($all->json('learners'))->firstWhere('state', 'submitted');
    $notSubmitted = collect($all->json('learners'))->firstWhere('state', 'not_submitted');
    expect($submitted['user']['name'])->toBe('Learner One')
        ->and($submitted['attempts_used'])->toBe(1)
        ->and($submitted['submitted_at'])->not->toBeNull()
        ->and($notSubmitted['user']['name'])->toBe('Learner Two')
        ->and($notSubmitted['completed'])->toBeTrue()
        ->and($notSubmitted['latest_submission'])->toBeNull();

    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners?state=not_submitted")
        ->assertOk()->assertJsonCount(1, 'learners')->assertJsonPath('learners.0.user.name', 'Learner Two');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners?search=One")
        ->assertOk()->assertJsonCount(1, 'learners')->assertJsonPath('learners.0.user.name', 'Learner One');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners?cohort_id={$t['cohort']->id}")
        ->assertOk()->assertJsonCount(2, 'learners');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners?cohort_id=999999")
        ->assertOk()->assertJsonCount(0, 'learners');
});

it('does not let optional or draft assignments block completion', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    // Optional published + required draft assignments stay unsubmitted.
    $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Optional Extra', 'instructions' => 'x',
        'sort_order' => 2, 'required' => false, 'status' => 'published',
    ]);
    $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Draft Required', 'instructions' => 'x',
        'sort_order' => 3, 'required' => true, 'status' => 'draft',
    ]);
    $t['enrollment']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment']->id,
        'user_id' => $t['learner']->id, 'version' => 1, 'content' => 'Approved evidence.',
        'status' => 'approved', 'submitted_at' => now(),
    ]);

    $this->actingAs($t['learner']);
    $mine = $this->getJson('/api/learning/my')->assertOk();
    expect($mine->json('enrollments.0.progress.assignments_total'))->toBe(1)
        ->and($mine->json('enrollments.0.progress.completed'))->toBeTrue()
        ->and($mine->json('enrollments.0.progress.next_missing'))->toBeNull();
});

it('updates late policy to lock_after_due and lists course learners by course and cohort', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['late_policy' => 'lock_after_due'])
        ->assertOk()->assertJsonPath('assignment.late_policy', 'lock_after_due');

    $learners = $this->getJson('/api/instructor/learners')->assertOk()
        ->assertJsonPath('counts.total', 2)
        ->assertJsonPath('courses.0.title', 'Founder Path')
        ->assertJsonPath('courses.0.cohorts.0.name', 'Cohort 1');
    $one = collect($learners->json('learners'))->firstWhere('user.name', 'Learner One');
    expect($one['course']['title'])->toBe('Founder Path')
        ->and($one['cohort']['name'])->toBe('Cohort 1')
        ->and($one['lessons_completed'])->toBe(1)
        ->and($one['progress_percent'])->toBe(50);

    $this->getJson("/api/instructor/learners?learning_path_id={$t['path']->id}&cohort_id={$t['cohort']->id}&search=Two")
        ->assertOk()->assertJsonCount(1, 'learners')->assertJsonPath('learners.0.user.name', 'Learner Two');
    $this->getJson('/api/instructor/learners?learning_path_id=999999')
        ->assertOk()->assertJsonCount(0, 'learners');
});

it('reorders assignments lessons and chapters by complete id list renumbering from one', function () {
    $t = makeA1Tenant();
    $second = $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Assignment 2',
        'sort_order' => 7, 'required' => false, 'status' => 'draft',
    ]);
    $lesson2 = $t['module']->lessons()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Lesson 2', 'content' => 'C', 'sort_order' => 9,
    ]);
    $module2 = $t['path']->modules()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Module 2', 'sort_order' => 5,
    ]);
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $this->putJson("/api/instructor/modules/{$t['module']->id}/assignments/order", [
        'assignment_ids' => [$second->id, $t['assignment']->id],
    ])->assertOk()
        ->assertJsonPath('order.0.id', $second->id)
        ->assertJsonPath('order.0.sort_order', 1)
        ->assertJsonPath('order.1.sort_order', 2);
    expect($second->fresh()->sort_order)->toBe(1)
        ->and($t['assignment']->fresh()->sort_order)->toBe(2);

    $this->putJson("/api/instructor/modules/{$t['module']->id}/lessons/order", [
        'lesson_ids' => [$lesson2->id, $t['lesson']->id],
    ])->assertOk();
    expect($lesson2->fresh()->sort_order)->toBe(1)
        ->and($t['lesson']->fresh()->sort_order)->toBe(2);

    $this->putJson("/api/instructor/paths/{$t['path']->id}/modules/order", [
        'module_ids' => [$module2->id, $t['module']->id],
    ])->assertOk();
    expect($module2->fresh()->sort_order)->toBe(1)
        ->and($t['module']->fresh()->sort_order)->toBe(2);
});

it('refuses incomplete duplicate and cross organization reorder lists without changes', function () {
    $t = makeA1Tenant();
    $other = makeA1Tenant('-other');
    $second = $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Assignment 2',
        'sort_order' => 2, 'required' => false, 'status' => 'draft',
    ]);
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    // Incomplete set and duplicated ids are refused.
    $this->putJson("/api/instructor/modules/{$t['module']->id}/assignments/order", [
        'assignment_ids' => [$t['assignment']->id],
    ])->assertStatus(422);
    $this->putJson("/api/instructor/modules/{$t['module']->id}/assignments/order", [
        'assignment_ids' => [$t['assignment']->id, $t['assignment']->id],
    ])->assertStatus(422);
    // An assignment from another organization makes the set invalid.
    $this->putJson("/api/instructor/modules/{$t['module']->id}/assignments/order", [
        'assignment_ids' => [$t['assignment']->id, $other['assignment']->id],
    ])->assertStatus(422);
    // A chapter from another organization is out of scope entirely.
    $this->putJson("/api/instructor/modules/{$other['module']->id}/assignments/order", [
        'assignment_ids' => [$other['assignment']->id],
    ])->assertForbidden();
    $this->putJson("/api/instructor/paths/{$other['path']->id}/modules/order", [
        'module_ids' => [$other['module']->id],
    ])->assertForbidden();

    expect($t['assignment']->fresh()->sort_order)->toBe(1)
        ->and($second->fresh()->sort_order)->toBe(2);

    // Organization admins stay view-only for ordering too.
    a1ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $this->putJson("/api/instructor/modules/{$t['module']->id}/assignments/order", [
        'assignment_ids' => [$second->id, $t['assignment']->id],
    ])->assertForbidden();
    expect($t['assignment']->fresh()->sort_order)->toBe(1);
});

it('shows assignment detail only inside the acting organization', function () {
    $t = makeA1Tenant();
    $other = makeA1Tenant('-detail');
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}")
        ->assertOk()->assertJsonPath('assignment.id', $t['assignment']->id)
        ->assertJsonPath('can_manage', true)->assertJsonPath('assignment.pending_count', 0);
    // Cross-organization and nonexistent ids are indistinguishable 404s.
    $this->getJson("/api/instructor/assignments/{$other['assignment']->id}")->assertNotFound();
    $this->getJson('/api/instructor/assignments/999999')->assertNotFound();

    a1ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}")
        ->assertOk()->assertJsonPath('can_manage', false)
        ->assertJsonPath('assignment.pending_count', null);
});

it('scopes pending_count and can_grade to cohorts the viewer may grade', function () {
    $t = makeA1Tenant();
    a1CompleteLesson($t);
    $this->actingAs($t['learner']);
    $this->postJson("/api/enrollments/{$t['enrollment']->id}/assignments/{$t['assignment']->id}/submit", ['content' => 'Evidence long enough here.'])
        ->assertCreated();

    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}")
        ->assertOk()->assertJsonPath('assignment.pending_count', 1);
    $learners = $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners")->assertOk();
    expect(collect($learners->json('learners'))->firstWhere('enrollment_id', $t['enrollment']->id)['can_grade'])->toBeTrue();

    // Org admin sees learners but never a grade action or pending count.
    a1ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $learners = $this->getJson("/api/instructor/assignments/{$t['assignment']->id}/learners")->assertOk();
    expect(collect($learners->json('learners'))->every(fn ($row) => $row['can_grade'] === false))->toBeTrue();
});

it('patches one tab without losing other tabs and clears deadline only with explicit null', function () {
    $t = makeA1Tenant();
    $t['assignment']->update(['due_at' => now()->addDays(7), 'max_attempts' => 3, 'instructions' => 'Keep me.']);
    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    // Content tab: title only; deadline/settings untouched (absent != null).
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['title' => 'Renamed'])->assertOk();
    expect($t['assignment']->fresh()->due_at)->not->toBeNull()
        ->and($t['assignment']->fresh()->max_attempts)->toBe(3)
        ->and($t['assignment']->fresh()->instructions)->toBe('Keep me.');

    // Deadline tab: explicit null clears; title/settings survive.
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['due_at' => null, 'late_policy' => 'lock_after_due'])->assertOk();
    expect($t['assignment']->fresh()->due_at)->toBeNull()
        ->and($t['assignment']->fresh()->title)->toBe('Renamed')
        ->and($t['assignment']->fresh()->max_attempts)->toBe(3);

    // Settings tab: attempts only; cleared deadline stays cleared.
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", ['max_attempts' => null])->assertOk();
    expect($t['assignment']->fresh()->max_attempts)->toBeNull()
        ->and($t['assignment']->fresh()->due_at)->toBeNull()
        ->and($t['assignment']->fresh()->late_policy)->toBe('lock_after_due');
});

it('serves instructor overview todo courses and classes with slow learner flags', function () {
    $t = makeA1Tenant();
    $other = makeA1Tenant('-space');
    // Curriculum: 2 lessons + 1 required published assignment (overdue),
    // 1 optional upcoming assignment, 1 draft.
    $t['module']->lessons()->create(['organization_id' => $t['organization']->id, 'title' => 'Lesson 2', 'content' => 'C', 'sort_order' => 2]);
    $t['assignment']->update(['due_at' => now()->subDay()]);
    $upcoming = $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Upcoming', 'instructions' => 'Later.',
        'sort_order' => 2, 'required' => false, 'status' => 'published', 'due_at' => now()->addDays(3),
    ]);
    $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Draft Brief', 'instructions' => 'Soon.',
        'sort_order' => 3, 'required' => true, 'status' => 'draft',
    ]);

    // Learner One: pending submission, required assignment overdue and
    // not approved -> slow via overdue_assignment.
    $t['enrollment']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment']->id,
        'user_id' => $t['learner']->id, 'version' => 1, 'content' => 'Pending evidence.',
        'status' => 'submitted', 'submitted_at' => now(),
    ]);
    // Learner Two: enrolled 20 days ago, approved the required assignment
    // 20 days ago, progress 1/3 (<50%), no activity since -> slow via
    // inactive_low_progress only.
    $t['enrollment2']->update(['enrolled_at' => now()->subDays(20)]);
    $t['enrollment2']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment']->id,
        'user_id' => $t['learner2']->id, 'version' => 1, 'content' => 'Approved evidence.',
        'status' => 'approved', 'submitted_at' => now()->subDays(20),
    ]);
    // Completed learner is never slow, even with the overdue assignment.
    $completedUser = User::create(['name' => 'Done Learner', 'email' => 'done@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    Enrollment::create([
        'organization_id' => $t['organization']->id, 'cohort_id' => $t['cohort']->id,
        'user_id' => $completedUser->id, 'status' => 'completed',
        'enrolled_at' => now()->subDays(30), 'completed_at' => now()->subDays(2),
    ]);

    a1ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $overview = $this->getJson('/api/instructor/overview')->assertOk()
        ->assertJsonPath('can_manage', true)
        ->assertJsonPath('counts.courses', 1)
        ->assertJsonPath('counts.classes', 1)
        ->assertJsonPath('counts.learners', 3)
        ->assertJsonPath('counts.completed_learners', 1)
        ->assertJsonPath('counts.slow_learners', 2)
        ->assertJsonPath('counts.pending_reviews', 1)
        ->assertJsonPath('counts.overdue_assignments', 1)
        ->assertJsonPath('counts.upcoming_deadlines', 1)
        ->assertJsonPath('counts.draft_assignments', 1)
        ->assertJsonPath('courses.0.id', $t['path']->id)
        ->assertJsonPath('courses.0.slow_learners_count', 2)
        ->assertJsonPath('classes.0.id', $t['cohort']->id)
        ->assertJsonPath('classes.0.can_grade', true)
        ->assertJsonPath('classes.0.pending_reviews_count', 1);
    $slow = collect($overview->json('slow_learners'))->keyBy('user.name');
    expect($slow->keys()->all())->toContain('Learner One', 'Learner Two')->not->toContain('Done Learner')
        ->and($slow['Learner One']['slow_reasons'])->toContain('overdue_assignment')
        ->and($slow['Learner One']['overdue_assignments'][0]['id'])->toBe($t['assignment']->id)
        ->and($slow['Learner Two']['slow_reasons'])->toBe(['inactive_low_progress'])
        ->and($slow['Learner Two']['progress_percent'])->toBe(33)
        ->and($slow['Learner Two']['days_enrolled'])->toBeGreaterThanOrEqual(20);

    $todo = $this->getJson('/api/instructor/todo')->assertOk()
        ->assertJsonPath('counts.pending_reviews', 1)
        ->assertJsonPath('pending_reviews.0.assignment_id', $t['assignment']->id)
        ->assertJsonPath('pending_reviews.0.can_grade', true)
        ->assertJsonPath('overdue_assignments.0.assignment_id', $t['assignment']->id)
        ->assertJsonPath('overdue_assignments.0.learners_not_approved', 2)
        ->assertJsonPath('upcoming_deadlines.0.assignment_id', $upcoming->id)
        ->assertJsonCount(2, 'slow_learners')
        ->assertJsonCount(1, 'draft_assignments');

    $this->getJson('/api/instructor/courses')->assertOk()
        ->assertJsonCount(1, 'courses')
        ->assertJsonPath('courses.0.learners_count', 3)
        ->assertJsonPath('courses.0.pending_reviews_count', 1);

    $course = $this->getJson("/api/instructor/courses/{$t['path']->id}")->assertOk()
        ->assertJsonPath('course.id', $t['path']->id)
        ->assertJsonPath('counts.learners', 3)
        ->assertJsonCount(1, 'classes')
        ->assertJsonCount(3, 'learners')
        ->assertJsonCount(2, 'slow_learners');
    $courseAssignment = collect($course->json('course.modules.0.assignments'))->firstWhere('id', $t['assignment']->id);
    expect($courseAssignment['learners_total'])->toBe(3)
        ->and($courseAssignment['learners_submitted_count'])->toBe(2)
        ->and($courseAssignment['learners_not_submitted_count'])->toBe(1)
        ->and($courseAssignment['approved_learners_count'])->toBe(1)
        ->and($courseAssignment['pending_learners_count'])->toBe(1)
        ->and($courseAssignment['pending_count'])->toBe(1)
        ->and($courseAssignment['counts']['pending'])->toBe(1)
        ->and($courseAssignment['cohorts'][0]['applied_due_at'])->not->toBeNull();

    $this->getJson("/api/instructor/classes?course_id={$t['path']->id}")->assertOk()
        ->assertJsonCount(1, 'classes')
        ->assertJsonPath('classes.0.slow_learners_count', 2)
        ->assertJsonPath('counts.slow_learners', 2);
    $this->getJson('/api/instructor/classes?course_id=999999')->assertOk()->assertJsonCount(0, 'classes');

    $class = $this->getJson("/api/instructor/classes/{$t['cohort']->id}")->assertOk()
        ->assertJsonPath('class.id', $t['cohort']->id)
        ->assertJsonPath('course.id', $t['path']->id)
        ->assertJsonCount(3, 'learners')
        ->assertJsonCount(2, 'slow_learners');
    $classAssignment = collect($class->json('assignments'))->firstWhere('id', $t['assignment']->id);
    expect($classAssignment['class_counts']['learners_total'])->toBe(3)
        ->and($classAssignment['class_counts']['pending_learners'])->toBe(1)
        ->and($classAssignment['class_counts']['approved_learners'])->toBe(1)
        ->and($classAssignment['applied_due_at'])->not->toBeNull();
    $classLearner = collect($class->json('learners'))->firstWhere('user.name', 'Learner Two');
    expect($classLearner['is_slow'])->toBeTrue()
        ->and($classLearner['last_activity_at'])->not->toBeNull();

    // Course learners carry the same slow flags.
    $learners = $this->getJson('/api/instructor/learners')->assertOk()
        ->assertJsonPath('counts.slow', 2);
    expect(collect($learners->json('learners'))->firstWhere('user.name', 'Learner One')['is_slow'])->toBeTrue();

    // Cross-organization course/class ids are indistinguishable 404s.
    $this->getJson("/api/instructor/courses/{$other['path']->id}")->assertNotFound();
    $this->getJson("/api/instructor/classes/{$other['cohort']->id}")->assertNotFound();
    $this->getJson('/api/instructor/courses/999999')->assertNotFound();
    $this->getJson('/api/instructor/classes/999999')->assertNotFound();

    // Organization admins read everything view-only.
    a1ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $this->getJson('/api/instructor/overview')->assertOk()
        ->assertJsonPath('can_manage', false)
        ->assertJsonPath('counts.pending_reviews', 1)
        ->assertJsonPath('classes.0.can_grade', false);
    $this->getJson("/api/instructor/courses/{$t['path']->id}")->assertOk()->assertJsonPath('can_manage', false);
    $this->getJson("/api/instructor/classes/{$t['cohort']->id}")->assertOk()->assertJsonPath('can_manage', false);
    $this->getJson('/api/instructor/todo')->assertOk()
        ->assertJsonPath('pending_reviews.0.can_grade', false);

    // No instructor/admin acting context: refused.
    $this->actingAs($t['learner']);
    $this->getJson('/api/instructor/overview')->assertForbidden();
    $this->getJson("/api/instructor/courses/{$t['path']->id}")->assertForbidden();
    $this->getJson("/api/instructor/classes/{$t['cohort']->id}")->assertForbidden();
});
