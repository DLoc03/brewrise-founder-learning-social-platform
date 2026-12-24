<?php

use App\Models\{AuditLog, Cohort, LearningPath, Organization, Project, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);
beforeEach(fn () => $this->withHeaders(['Origin' => 'http://localhost:3003', 'Referer' => 'http://localhost:3003/en']));

function loopUser(string $name, ?string $role = null, string $verification = 'verified'): User
{
    $u = User::create(['name' => $name, 'email' => strtolower(str_replace(' ', '-', $name)).'-'.uniqid().'@brewrise.test',
        'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $u->profile()->create(['visibility' => 'public']);
    if ($role) {
        $u->roleProfiles()->create(['role' => $role, 'status' => 'active', 'verification_status' => $verification]);
    }

    return $u;
}

it('walks one cohort from learner to confirmed investment commitment', function () {
    $org = Organization::create(['name' => 'Anchor', 'slug' => 'anchor-'.uniqid(), 'status' => 'approved']);
    $otherOrg = Organization::create(['name' => 'Second', 'slug' => 'second-'.uniqid(), 'status' => 'approved']);
    $path = LearningPath::create(['organization_id' => $org->id, 'title' => 'Founder Path', 'slug' => 'founder-path-'.uniqid(),
        'status' => 'published', 'visibility' => 'public', 'attainable_gate' => 'founder_ready']);
    $module = $path->modules()->create(['organization_id' => $org->id, 'title' => 'Module 1', 'sort_order' => 1]);
    $lesson = $module->lessons()->create(['organization_id' => $org->id, 'title' => 'Lesson 1', 'content' => 'Content', 'sort_order' => 1]);
    $assignment = $module->assignments()->create(['organization_id' => $org->id, 'title' => 'Assignment 1',
        'instructions' => 'Submit evidence.', 'sort_order' => 1, 'required' => true]);
    $cohort = Cohort::create(['organization_id' => $org->id, 'learning_path_id' => $path->id,
        'name' => 'Cohort 1', 'slug' => 'cohort-'.uniqid(), 'status' => 'open']);

    $instructor = loopUser('Instructor', 'instructor', 'confirmed');
    $instructor->organizationMemberships()->create(['organization_id' => $org->id, 'membership_role' => 'instructor', 'status' => 'active']);
    $cohort->instructors()->create(['organization_id' => $org->id, 'user_id' => $instructor->id]);
    $learner = loopUser('Learner', 'learner');
    $mentor = loopUser('Mentor', 'mentor');
    $investor = loopUser('Investor', 'investor');
    $outsider = loopUser('Outsider', 'learner');
    $otherOrgAdmin = loopUser('Second Admin', 'organization_admin', 'confirmed');
    $otherOrgAdmin->organizationMemberships()->create(['organization_id' => $otherOrg->id, 'membership_role' => 'organization_admin', 'status' => 'active']);

    // Learning: enroll, complete lesson, submit, instructor approves.
    $enrollmentId = $this->actingAs($learner)->postJson("/api/cohorts/{$cohort->id}/enroll")
        ->assertCreated()->json('enrollment.id');
    $this->postJson("/api/enrollments/{$enrollmentId}/lessons/{$lesson->id}/complete")->assertOk();
    $submissionId = $this->postJson("/api/enrollments/{$enrollmentId}/assignments/{$assignment->id}/submit",
        ['content' => 'Customer interview evidence summary.'])->assertCreated()->json('submission.id');

    // Tenant isolation: outsider cannot touch the enrollment.
    $this->actingAs($outsider)->getJson("/api/enrollments/{$enrollmentId}")->assertForbidden();

    $this->actingAs($instructor)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $org->id, 'membership_role' => 'instructor'])
        ->assertOk();
    $this->postJson("/api/instructor/submissions/{$submissionId}/review",
        ['decision' => 'approved', 'feedback' => 'Convincing evidence.'])
        ->assertOk()->assertJsonPath('progress.completed', true);
    $this->assertDatabaseHas('evidence_items', ['user_id' => $learner->id,
        'kind' => 'learning_path_completed', 'trust_label' => 'system_recorded']);

    // Project: gate stays closed on self-declared evidence alone.
    $projectId = $this->actingAs($learner)->postJson('/api/projects', [
        'organization_id' => $org->id, 'name' => 'Cafe Queue', 'visibility' => 'public',
        'problem' => 'Queues', 'target_customer' => 'Coffee shops', 'solution' => 'Pre-order',
        'business_model' => 'Subscription', 'funding_ask' => 'USD 10,000',
    ])->assertCreated()->assertJsonPath('gate.passed', false)->json('project.id');
    $evidenceId = $this->postJson("/api/projects/{$projectId}/evidence", [
        'kind' => 'problem_evidence', 'title' => 'Owner interviews',
    ])->assertCreated()->assertJsonPath('gate.passed', false)->json('evidence.id');

    // Mentor accepts, confirms evidence, marks pitch-ready: gate opens.
    $this->postJson("/api/projects/{$projectId}/mentors", ['email' => $mentor->email])->assertCreated();
    $this->actingAs($mentor)->postJson("/api/projects/{$projectId}/mentors/accept")->assertOk();
    $this->postJson("/api/projects/{$projectId}/evidence/{$evidenceId}/confirm")
        ->assertOk()->assertJsonPath('gate.passed', false);
    $this->postJson("/api/projects/{$projectId}/feedback", ['kind' => 'pitch_ready', 'body' => 'Ready to pitch.'])
        ->assertCreated()->assertJsonPath('gate.passed', true);
    expect(Project::find($projectId)->stage)->toBe('founder_ready');

    // Investor connects; both sides confirm; project funded.
    $connectionId = $this->actingAs($investor)->getJson('/api/investor/projects')->assertOk()
        ->assertJsonPath('projects.0.id', $projectId)->json('projects.0.connection.id');
    $connectionId = $this->postJson("/api/projects/{$projectId}/connections", ['message' => 'Interested.'])
        ->assertCreated()->json('connection.id');
    $this->actingAs($learner)->postJson("/api/connections/{$connectionId}/respond", ['decision' => 'accepted'])->assertOk();
    $commitmentId = $this->actingAs($investor)->postJson("/api/connections/{$connectionId}/commitments",
        ['amount' => 10000, 'currency' => 'USD', 'type' => 'convertible'])->assertCreated()->json('commitment.id');
    $this->postJson("/api/commitments/{$commitmentId}/confirm")->assertOk()
        ->assertJsonPath('commitment.status', 'partially_confirmed');
    expect(Project::find($projectId)->stage)->toBe('founder_ready');
    $this->actingAs($learner)->postJson("/api/commitments/{$commitmentId}/confirm")->assertOk()
        ->assertJsonPath('commitment.status', 'confirmed');
    expect(Project::find($projectId)->stage)->toBe('funded');

    // Profile: badges and journey updated automatically.
    $profile = $this->actingAs($outsider)->getJson("/api/profiles/{$learner->id}")->assertOk()->json('data');
    $codes = collect($profile['badges'])->pluck('code');
    expect($codes)->toContain('path_completed', 'founder_ready', 'funded')
        ->and(collect($profile['journey'])->pluck('kind'))->toContain('badge_awarded');

    // Audit: commitment confirmation recorded; platform admin can read the log.
    expect(AuditLog::where('action', 'investment_commitment.confirmed')->exists())->toBeTrue();
    $platform = loopUser('Platform Admin');
    $platform->platformAdmin()->create(['status' => 'active']);
    $this->actingAs($platform)->withSession(['acting_context' => ['type' => 'platform']])
        ->getJson('/api/admin/audit-logs')->assertOk();

    // Tenant isolation: second organization admin cannot see the first tenant.
    $this->actingAs($otherOrgAdmin)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $otherOrg->id, 'membership_role' => 'organization_admin'])
        ->assertOk();
    $this->getJson("/api/admin/organizations/{$org->id}/overview")->assertForbidden();
    $this->getJson('/api/admin/approvals')->assertForbidden();
});
