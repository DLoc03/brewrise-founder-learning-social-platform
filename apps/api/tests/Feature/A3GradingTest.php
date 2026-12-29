<?php

use App\Models\Assignment;
use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\EvidenceItem;
use App\Models\InstructorReview;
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

/** Tenant: one module/lesson/published assignment, instructor, org admin, two learners. */
function makeA3Tenant(string $suffix = ''): array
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

function a3ActAs($case, User $user, Organization $organization, string $role): void
{
    $case->actingAs($user)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $organization->id, 'membership_role' => $role])
        ->assertOk();
}

function a3Submission(array $t, ?Enrollment $enrollment = null, ?Assignment $assignment = null): Submission
{
    $enrollment ??= $t['enrollment'];
    $assignment ??= $t['assignment'];

    return $enrollment->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $assignment->id,
        'user_id' => $enrollment->user_id, 'version' => 1,
        'content' => 'Evidence long enough here.', 'status' => 'submitted', 'submitted_at' => now(),
    ]);
}

it('defaults legacy assignments to pass/fail and validates grading configuration', function () {
    $t = makeA3Tenant();
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $this->getJson("/api/instructor/assignments/{$t['assignment']->id}")->assertOk()
        ->assertJsonPath('assignment.grading_mode', 'pass_fail')
        ->assertJsonPath('assignment.max_score', 100)
        ->assertJsonPath('assignment.passing_score', 50)
        ->assertJsonPath('assignment.rubric', null);

    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Scored', 'grading_mode' => 'score', 'passing_score' => 101,
    ])->assertUnprocessable()->assertJsonValidationErrors('passing_score');
    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Scored', 'grading_mode' => 'score',
        'rubric' => [['title' => 'Content', 'max_score' => 90]],
    ])->assertUnprocessable()->assertJsonValidationErrors('rubric');
    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Scored', 'grading_mode' => 'score',
        'rubric' => [['title' => 'Content', 'max_score' => 50], ['title' => 'content', 'max_score' => 50]],
    ])->assertUnprocessable()->assertJsonValidationErrors('rubric');
    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Scored', 'grading_mode' => 'score',
        'rubric' => [['title' => '', 'max_score' => 100]],
    ])->assertUnprocessable();

    $this->postJson('/api/instructor/assignments', [
        'path_module_id' => $t['module']->id, 'title' => 'Scored', 'grading_mode' => 'score', 'passing_score' => 60,
        'rubric' => [
            ['title' => 'Content', 'description' => 'Depth', 'max_score' => 60],
            ['title' => 'Evidence', 'max_score' => 40],
        ],
    ])->assertCreated()
        ->assertJsonPath('assignment.grading_mode', 'score')
        ->assertJsonPath('assignment.max_score', 100)
        ->assertJsonPath('assignment.passing_score', 60)
        ->assertJsonPath('assignment.rubric.0.title', 'Content')
        ->assertJsonPath('assignment.rubric.1.max_score', 40);
});

it('preselects the decision from the score and requires an override reason to differ', function () {
    $t = makeA3Tenant();
    $t['assignment']->update(['grading_mode' => 'score', 'passing_score' => 50]);
    $submission = a3Submission($t);
    $submission2 = a3Submission($t, $t['enrollment2']);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    // Score mode requires a score.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", ['decision' => 'approved'])
        ->assertUnprocessable()->assertJsonValidationErrors('score');
    // 40 < 50 suggests revision; approving needs an override reason.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", ['decision' => 'approved', 'score' => 40])
        ->assertUnprocessable()->assertJsonValidationErrors('override_reason');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 40, 'override_reason' => 'Strong live demo.',
    ])->assertOk()
        ->assertJsonPath('submission.status', 'approved')
        ->assertJsonPath('suggested_decision', 'revision_requested')
        ->assertJsonPath('review.score', 40)
        ->assertJsonPath('review.passing_score_snapshot', 50)
        ->assertJsonPath('review.override_reason', 'Strong live demo.');

    // 80 >= 50 suggests approved; requesting revision needs a reason too.
    $this->postJson("/api/instructor/submissions/{$submission2->id}/review", [
        'decision' => 'revision_requested', 'score' => 80, 'feedback' => 'Polish the ending.',
    ])->assertUnprocessable()->assertJsonValidationErrors('override_reason');
    $this->postJson("/api/instructor/submissions/{$submission2->id}/review", [
        'decision' => 'revision_requested', 'score' => 80, 'feedback' => 'Polish the ending.',
        'override_reason' => 'Citations missing despite the score.',
    ])->assertOk()->assertJsonPath('suggested_decision', 'approved');

    // Pass/fail reviews keep a null score even if one is sent.
    $t['assignment']->update(['grading_mode' => 'pass_fail']);
    $submission3 = $t['enrollment']->submissions()->create([
        'organization_id' => $t['organization']->id, 'assignment_id' => $t['assignment']->id,
        'user_id' => $t['learner']->id, 'version' => 2, 'content' => 'Second attempt here.',
        'status' => 'submitted', 'submitted_at' => now(),
    ]);
    // The first attempt is approved, so review the pass/fail path on a fresh assignment instead.
    $plain = $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'Plain', 'sort_order' => 2,
        'required' => false, 'status' => 'published',
    ]);
    $plainSubmission = a3Submission($t, $t['enrollment'], $plain);
    $this->postJson("/api/instructor/submissions/{$plainSubmission->id}/review", ['decision' => 'approved', 'score' => 99])
        ->assertOk()->assertJsonPath('review.score', null)->assertJsonPath('suggested_decision', null);
    expect($submission3->fresh()->status)->toBe('submitted');
});

it('computes the rubric total server-side and snapshots the rubric against later edits', function () {
    $t = makeA3Tenant();
    $t['assignment']->update([
        'grading_mode' => 'score', 'passing_score' => 50,
        'rubric' => [
            ['title' => 'Content', 'description' => 'Depth', 'max_score' => 60],
            ['title' => 'Evidence', 'description' => null, 'max_score' => 40],
        ],
    ]);
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    // Queue payload carries the grading configuration.
    $this->getJson('/api/instructor/submissions')->assertOk()
        ->assertJsonPath('submissions.0.assignment.grading_mode', 'score')
        ->assertJsonPath('submissions.0.assignment.passing_score', 50)
        ->assertJsonPath('submissions.0.assignment.rubric.0.title', 'Content');

    // Missing a criterion, exceeding a criterion max, and a mismatched
    // client total are all refused.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved',
        'rubric_scores' => [['title' => 'Content', 'max_score' => 60, 'score' => 50]],
    ])->assertUnprocessable()->assertJsonValidationErrors('rubric_scores');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved',
        'rubric_scores' => [
            ['title' => 'Content', 'max_score' => 60, 'score' => 61],
            ['title' => 'Evidence', 'max_score' => 40, 'score' => 30],
        ],
    ])->assertUnprocessable()->assertJsonValidationErrors('rubric_scores');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 90,
        'rubric_scores' => [
            ['title' => 'Content', 'max_score' => 60, 'score' => 50],
            ['title' => 'Evidence', 'max_score' => 40, 'score' => 30],
        ],
    ])->assertUnprocessable()->assertJsonValidationErrors('score');

    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved',
        'rubric_scores' => [
            ['title' => 'Evidence', 'max_score' => 40, 'score' => 30, 'comment' => 'Good quotes.'],
            ['title' => 'Content', 'max_score' => 60, 'score' => 50],
        ],
    ])->assertOk()
        ->assertJsonPath('review.score', 80)
        ->assertJsonPath('review.rubric_scores.0.title', 'Content')
        ->assertJsonPath('review.rubric_scores.1.comment', 'Good quotes.')
        ->assertJsonPath('review.rubric_snapshot.0.max_score', 60);

    // Editing the configuration afterwards applies to future reviews
    // only; the published snapshot is unchanged everywhere it shows.
    $this->patchJson("/api/instructor/assignments/{$t['assignment']->id}", [
        'passing_score' => 90,
        'rubric' => [['title' => 'Content', 'max_score' => 50], ['title' => 'Evidence', 'max_score' => 50]],
    ])->assertOk()->assertJsonPath('assignment.passing_score', 90);
    $this->getJson('/api/instructor/submissions?status=approved')->assertOk()
        ->assertJsonPath('submissions.0.assignment.passing_score', 90)
        ->assertJsonPath('submissions.0.reviews.0.score', 80)
        ->assertJsonPath('submissions.0.reviews.0.passing_score_snapshot', 50)
        ->assertJsonPath('submissions.0.reviews.0.rubric_snapshot.0.max_score', 60);

    // The learner sees their score and the new assignment configuration.
    $this->actingAs($t['learner']);
    $mine = $this->getJson('/api/learning/my')->assertOk();
    expect((float) $mine->json('enrollments.0.submissions.0.reviews.0.score'))->toBe(80.0);
    $row = collect($mine->json('enrollments.0.cohort.learning_path.modules'))
        ->flatMap(fn ($m) => $m['assignments'])->firstWhere('id', $t['assignment']->id);
    expect($row['grading_mode'])->toBe('score')
        ->and((float) $row['passing_score'])->toBe(90.0)
        ->and($row['rubric'][0]['max_score'])->toEqual(50);
});

it('keeps review drafts private with optimistic-lock version conflicts', function () {
    $t = makeA3Tenant();
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")
        ->assertOk()->assertJsonPath('draft', null);
    $this->putJson("/api/instructor/submissions/{$submission->id}/review-draft", [
        'decision' => 'revision_requested', 'feedback' => 'Draft notes', 'score' => 35, 'version' => 0,
    ])->assertOk()->assertJsonPath('draft.version', 1)->assertJsonPath('draft.score', 35);
    // Stale tab (still version 0) conflicts and learns the current version.
    $this->putJson("/api/instructor/submissions/{$submission->id}/review-draft", [
        'feedback' => 'Stale overwrite', 'version' => 0,
    ])->assertStatus(409)->assertJsonPath('current_version', 1)
        ->assertJsonPath('draft.feedback', 'Draft notes');
    $this->putJson("/api/instructor/submissions/{$submission->id}/review-draft", [
        'feedback' => 'Updated notes', 'version' => 1,
    ])->assertOk()->assertJsonPath('draft.version', 2)->assertJsonPath('draft.feedback', 'Updated notes');

    // A second instructor of the same cohort has their own draft space.
    $instructor2 = User::create(['name' => 'Instructor Two', 'email' => 'instructor2@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $instructor2->profile()->create([]);
    $instructor2->roleProfiles()->create(['role' => 'instructor', 'status' => 'active', 'verification_status' => 'confirmed']);
    $instructor2->organizationMemberships()->create(['organization_id' => $t['organization']->id, 'membership_role' => 'instructor', 'status' => 'active']);
    $t['cohort']->instructors()->create(['organization_id' => $t['organization']->id, 'user_id' => $instructor2->id]);
    a3ActAs($this, $instructor2, $t['organization'], 'instructor');
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")
        ->assertOk()->assertJsonPath('draft', null);

    // An instructor of another cohort in the same organization: 404, no leak.
    $outsider = User::create(['name' => 'Outsider', 'email' => 'outsider@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $outsider->profile()->create([]);
    $outsider->roleProfiles()->create(['role' => 'instructor', 'status' => 'active', 'verification_status' => 'confirmed']);
    $outsider->organizationMemberships()->create(['organization_id' => $t['organization']->id, 'membership_role' => 'instructor', 'status' => 'active']);
    a3ActAs($this, $outsider, $t['organization'], 'instructor');
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")->assertNotFound();
    $this->putJson("/api/instructor/submissions/{$submission->id}/review-draft", ['feedback' => 'Nope', 'version' => 0])->assertNotFound();

    // Organization admin and learner cannot read the draft.
    a3ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")->assertForbidden();
    $this->actingAs($t['learner']);
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")->assertForbidden();

    // Publishing the review deletes the publisher's draft.
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'feedback' => 'Add quotes.',
    ])->assertOk();
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")
        ->assertOk()->assertJsonPath('draft', null);
    $this->deleteJson("/api/instructor/submissions/{$submission->id}/review-draft")
        ->assertOk()->assertJsonPath('deleted', false);
    $this->putJson("/api/instructor/submissions/{$submission->id}/review-draft", [
        'feedback' => 'Regrade notes', 'version' => null,
    ])->assertOk()->assertJsonPath('draft.version', 1);
    $this->deleteJson("/api/instructor/submissions/{$submission->id}/review-draft")
        ->assertOk()->assertJsonPath('deleted', true);
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")
        ->assertOk()->assertJsonPath('draft', null);
});

it('regrades with a mandatory reason, new version, and no duplicate attempt grant', function () {
    $t = makeA3Tenant();
    $t['assignment']->update(['grading_mode' => 'score', 'passing_score' => 50, 'max_attempts' => 1]);
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'score' => 30, 'feedback' => 'Add quotes.',
    ])->assertOk()->assertJsonPath('extra_attempt_granted', true)
        ->assertJsonPath('review.review_version', 1)->assertJsonPath('review.is_regrade', false);
    expect($t['assignment']->fresh()->revisionGrantsFor($t['enrollment']->id))->toBe(1)
        ->and($t['assignment']->fresh()->attemptsLeftFor($t['enrollment']->id))->toBe(1);

    // Regrade without a reason, and with a stale expected status, refuse.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'score' => 35, 'feedback' => 'Still thin.',
    ])->assertUnprocessable()->assertJsonValidationErrors('regrade_reason');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 80, 'expected_status' => 'submitted',
        'regrade_reason' => 'Rechecked the evidence.',
    ])->assertStatus(409);

    // Regrading revision -> revision creates version 2, grants nothing new.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'score' => 35, 'feedback' => 'Still thin.',
        'regrade_reason' => 'Score corrected after re-reading.',
    ])->assertOk()->assertJsonPath('extra_attempt_granted', false)
        ->assertJsonPath('review.review_version', 2)->assertJsonPath('review.is_regrade', true)
        ->assertJsonPath('review.regrade_reason', 'Score corrected after re-reading.');
    expect($t['assignment']->fresh()->revisionGrantsFor($t['enrollment']->id))->toBe(1)
        ->and(InstructorReview::where('submission_id', $submission->id)->count())->toBe(2);

    // Regrading to approved withdraws the grant and records evidence.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 80, 'regrade_reason' => 'Missing page was attached.',
    ])->assertOk()->assertJsonPath('review.review_version', 3);
    expect($t['assignment']->fresh()->revisionGrantsFor($t['enrollment']->id))->toBe(0);
    $evidence = EvidenceItem::where('kind', 'assignment_approved')->where('user_id', $t['learner']->id)->first();
    expect($evidence)->not->toBeNull()
        ->and($evidence->status)->toBe('recorded')
        ->and($evidence->metadata['superseded'])->toBeFalse();

    // Regrading back to revision keeps the historical evidence, marked
    // superseded, and grants exactly one attempt again.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'score' => 20, 'feedback' => 'Sources do not check out.',
        'regrade_reason' => 'Integrity recheck.',
    ])->assertOk()->assertJsonPath('extra_attempt_granted', true);
    $evidence->refresh();
    expect($evidence->status)->toBe('recorded')
        ->and($evidence->metadata['superseded'])->toBeTrue()
        ->and($evidence->metadata['effective_decision'])->toBe('revision_requested')
        ->and($t['assignment']->fresh()->revisionGrantsFor($t['enrollment']->id))->toBe(1)
        ->and($submission->fresh()->status)->toBe('revision_requested');
});

it('replays an idempotent review instead of creating a duplicate', function () {
    $t = makeA3Tenant();
    $t['assignment']->update(['grading_mode' => 'score', 'passing_score' => 50]);
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');

    $first = $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 70, 'idempotency_key' => 'review-abc',
        'expected_status' => 'submitted',
    ])->assertOk()->assertJsonPath('idempotent_replay', false);
    // Same key, even with a different payload and stale expected status,
    // returns the original review and changes nothing.
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'revision_requested', 'score' => 10, 'feedback' => 'Changed my mind.',
        'idempotency_key' => 'review-abc', 'expected_status' => 'submitted',
    ])->assertOk()->assertJsonPath('idempotent_replay', true)
        ->assertJsonPath('review.id', $first->json('review.id'))
        ->assertJsonPath('submission.status', 'approved');
    expect(InstructorReview::where('submission_id', $submission->id)->count())->toBe(1);
});

it('isolates grading, drafts and the gradebook across organizations', function () {
    $t = makeA3Tenant();
    $other = makeA3Tenant('-b');
    $submission = a3Submission($t);

    a3ActAs($this, $other['instructor'], $other['organization'], 'instructor');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", ['decision' => 'approved'])
        ->assertForbidden();
    $this->getJson("/api/instructor/submissions/{$submission->id}/review-draft")->assertNotFound();
    $this->getJson("/api/instructor/classes/{$t['cohort']->id}/gradebook")->assertNotFound();
    expect($submission->fresh()->status)->toBe('submitted')
        ->and(InstructorReview::count())->toBe(0);
});

it('serves the class gradebook to its instructor and view-only to the org admin', function () {
    $t = makeA3Tenant();
    $t['assignment']->update(['grading_mode' => 'score', 'passing_score' => 50]);
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 72.5,
    ])->assertOk();

    $book = $this->getJson("/api/instructor/classes/{$t['cohort']->id}/gradebook")->assertOk()
        ->assertJsonPath('can_grade', true)
        ->assertJsonPath('assignments.0.id', $t['assignment']->id)
        ->assertJsonPath('assignments.0.grading_mode', 'score')
        ->assertJsonPath('assignments.0.passing_score', 50)
        ->assertJsonCount(2, 'learners');
    $row = collect($book->json('learners'))->firstWhere('user_id', $t['learner']->id);
    $result = $row['results'][$t['assignment']->id];
    expect($row['name'])->toBe('Learner One')
        ->and($row['enrollment_id'])->toBe($t['enrollment']->id)
        ->and($result['status'])->toBe('approved')
        ->and((float) $result['score'])->toBe(72.5)
        ->and((float) $result['max_score'])->toBe(100.0)
        ->and($result['attempts'])->toBe(1)
        ->and($result['submitted_at'])->not->toBeNull()
        ->and((float) $row['average_score'])->toBe(72.5);
    $empty = collect($book->json('learners'))->firstWhere('user_id', $t['learner2']->id);
    expect($empty['results'][$t['assignment']->id]['status'])->toBe('not_submitted')
        ->and($empty['results'][$t['assignment']->id]['score'])->toBeNull()
        ->and($empty['average_score'])->toBeNull();

    a3ActAs($this, $t['orgAdmin'], $t['organization'], 'organization_admin');
    $this->getJson("/api/instructor/classes/{$t['cohort']->id}/gradebook")
        ->assertOk()->assertJsonPath('can_grade', false);

    // An instructor who does not teach this cohort is refused.
    $outsider = User::create(['name' => 'Outsider', 'email' => 'outsider@brewrise.test', 'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $outsider->profile()->create([]);
    $outsider->roleProfiles()->create(['role' => 'instructor', 'status' => 'active', 'verification_status' => 'confirmed']);
    $outsider->organizationMemberships()->create(['organization_id' => $t['organization']->id, 'membership_role' => 'instructor', 'status' => 'active']);
    a3ActAs($this, $outsider, $t['organization'], 'instructor');
    $this->getJson("/api/instructor/classes/{$t['cohort']->id}/gradebook")->assertForbidden();
});

it('never exposes scores on the public profile', function () {
    $t = makeA3Tenant();
    $t['assignment']->update(['grading_mode' => 'score', 'passing_score' => 50]);
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", [
        'decision' => 'approved', 'score' => 87,
    ])->assertOk();

    $this->actingAs($t['learner2']);
    $profile = $this->getJson("/api/profiles/{$t['learner']->id}")->assertOk();
    expect($profile->getContent())->not->toContain('"score"')
        ->not->toContain('rubric');
    // The achievement itself is visible; only the score is private.
    expect(collect($profile->json('data.journey'))->pluck('kind'))->toContain('assignment_approved');
});

it('preserves completion when new required content appears after completing', function () {
    $t = makeA3Tenant();
    $t['enrollment']->lessonProgress()->create([
        'organization_id' => $t['organization']->id, 'lesson_id' => $t['lesson']->id,
        'user_id' => $t['learner']->id, 'status' => 'completed', 'completed_at' => now(),
    ]);
    $submission = a3Submission($t);
    a3ActAs($this, $t['instructor'], $t['organization'], 'instructor');
    $this->postJson("/api/instructor/submissions/{$submission->id}/review", ['decision' => 'approved'])
        ->assertOk()
        ->assertJsonPath('progress.completed', true)
        ->assertJsonPath('progress.percent', 100)
        ->assertJsonPath('progress.completion_preserved', false);
    expect($t['enrollment']->fresh()->status)->toBe('completed')
        ->and($t['enrollment']->fresh()->completed_at)->not->toBeNull();

    // A new required published assignment grows the current curriculum:
    // completion, evidence and status stay; progress reports the gap.
    $t['module']->assignments()->create([
        'organization_id' => $t['organization']->id, 'title' => 'New required', 'sort_order' => 2,
        'required' => true, 'status' => 'published',
    ]);

    $this->actingAs($t['learner']);
    $this->getJson("/api/enrollments/{$t['enrollment']->id}")->assertOk()
        ->assertJsonPath('enrollment.progress.completed', true)
        ->assertJsonPath('enrollment.progress.status', 'completed')
        ->assertJsonPath('enrollment.progress.percent', 67)
        ->assertJsonPath('enrollment.progress.current_percent', 67)
        ->assertJsonPath('enrollment.progress.completed_percent', 100)
        ->assertJsonPath('enrollment.progress.completion_preserved', true)
        ->assertJsonPath('enrollment.progress.new_required_count', 1);
    $completedAt = $this->getJson("/api/enrollments/{$t['enrollment']->id}")->json('enrollment.progress.completed_at');
    expect($completedAt)->not->toBeNull()
        ->and($t['enrollment']->fresh()->status)->toBe('completed')
        ->and(EvidenceItem::where('kind', 'learning_path_completed')->where('user_id', $t['learner']->id)->exists())->toBeTrue();
});
