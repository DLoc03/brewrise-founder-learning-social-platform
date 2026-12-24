<?php

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\PlatformRule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->withHeaders(['Origin' => 'http://localhost:3003', 'Referer' => 'http://localhost:3003/en']);
});

function adminUser(string $email): User
{
    $user = User::create([
        'name' => 'Sample User', 'email' => $email,
        'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active',
    ]);
    $user->profile()->create([]);

    return $user;
}

function platformAdmin(): User
{
    $user = adminUser('platform@brewrise.test');
    $user->platformAdmin()->create(['status' => 'active']);

    return $user;
}

function asPlatform($test, User $user)
{
    // Context validation itself is covered by AuthTenantIsolationTest;
    // here the validated context is placed in the session directly.
    $test->actingAs($user)->withSession(['acting_context' => ['type' => 'platform']]);

    return $test;
}

function asOrganizationAdmin($test, User $user, Organization $organization)
{
    $test->actingAs($user)->withSession(['acting_context' => [
        'type' => 'organization', 'organization_id' => $organization->id,
        'membership_role' => 'organization_admin',
    ]]);

    return $test;
}

it('requires the platform context for approvals, rules, and the full audit log', function () {
    $platform = platformAdmin();

    $this->actingAs($platform)->getJson('/api/admin/approvals')->assertForbidden();
    $this->getJson('/api/admin/audit-logs')->assertForbidden();
    $this->getJson('/api/admin/rules')->assertForbidden();

    asPlatform($this, $platform);
    $this->getJson('/api/admin/overview')->assertOk()
        ->assertJsonPath('acting_context.type', 'platform');
    $this->getJson('/api/admin/approvals')->assertOk();
    $this->getJson('/api/admin/audit-logs')->assertOk();
});

it('approves and rejects mentor and investor requests with a required reason and audit entry', function () {
    $platform = platformAdmin();
    $mentorApplicant = adminUser('mentor-applicant@brewrise.test');
    $mentorProfile = $mentorApplicant->roleProfiles()->create(
        ['role' => 'mentor', 'status' => 'active', 'verification_status' => 'pending']);
    $investorApplicant = adminUser('investor-applicant@brewrise.test');
    $investorProfile = $investorApplicant->roleProfiles()->create(
        ['role' => 'investor', 'status' => 'active', 'verification_status' => 'pending']);

    asPlatform($this, $platform);
    $this->getJson('/api/admin/approvals')->assertOk()
        ->assertJsonCount(2, 'approvals');

    // Reason is mandatory.
    $this->postJson("/api/admin/approvals/role-profiles/{$mentorProfile->id}/decision",
        ['decision' => 'approve'])->assertUnprocessable();

    $this->postJson("/api/admin/approvals/role-profiles/{$mentorProfile->id}/decision",
        ['decision' => 'approve', 'reason' => 'Track record confirmed with references.'])
        ->assertOk()->assertJsonPath('status', 'verified');
    expect($mentorProfile->fresh()->verification_status)->toBe('verified');

    $this->postJson("/api/admin/approvals/role-profiles/{$investorProfile->id}/decision",
        ['decision' => 'reject', 'reason' => 'Identity documents incomplete.'])
        ->assertOk()->assertJsonPath('status', 'rejected');

    // A decided request cannot be decided again.
    $this->postJson("/api/admin/approvals/role-profiles/{$mentorProfile->id}/decision",
        ['decision' => 'reject', 'reason' => 'Second decision attempt.'])->assertUnprocessable();

    $entry = AuditLog::where('action', 'admin.role_approved')->first();
    expect($entry)->not->toBeNull()
        ->and($entry->actor_user_id)->toBe($platform->id)
        ->and($entry->acting_context['type'])->toBe('platform')
        ->and($entry->reason)->toBe('Track record confirmed with references.');
});

it('approves a pending organization and activates its applicant admin', function () {
    $platform = platformAdmin();
    $organization = Organization::create(['name' => 'Harbor', 'slug' => 'harbor', 'status' => 'pending']);
    $applicant = adminUser('harbor-admin@brewrise.test');
    $membership = $applicant->organizationMemberships()->create(
        ['organization_id' => $organization->id, 'membership_role' => 'organization_admin', 'status' => 'pending']);

    asPlatform($this, $platform);
    $this->postJson("/api/admin/approvals/organizations/{$organization->id}/decision",
        ['decision' => 'approve', 'reason' => 'Training plan and instructors reviewed.'])
        ->assertOk()->assertJsonPath('status', 'approved');

    expect($organization->fresh()->status)->toBe('approved')
        ->and($membership->fresh()->status)->toBe('active');
    $this->assertDatabaseHas('audit_logs', [
        'action' => 'admin.organization_approved', 'subject_id' => $organization->id,
        'reason' => 'Training plan and instructors reviewed.',
    ]);
});

it('keeps an organization admin inside the tenant and away from global grants', function () {
    $anchor = Organization::create(['name' => 'Anchor', 'slug' => 'anchor', 'status' => 'approved']);
    $second = Organization::create(['name' => 'Second', 'slug' => 'second', 'status' => 'approved']);
    $orgAdmin = adminUser('org-admin@brewrise.test');
    $orgAdmin->organizationMemberships()->create(
        ['organization_id' => $anchor->id, 'membership_role' => 'organization_admin', 'status' => 'active']);
    $member = adminUser('member@brewrise.test');
    $membership = $member->organizationMemberships()->create(
        ['organization_id' => $anchor->id, 'membership_role' => 'learner', 'status' => 'active']);
    $pendingMentor = adminUser('pending-mentor@brewrise.test')
        ->roleProfiles()->create(['role' => 'mentor', 'status' => 'active', 'verification_status' => 'pending']);

    asOrganizationAdmin($this, $orgAdmin, $anchor);

    // Own tenant overview and member management work.
    $this->getJson("/api/admin/organizations/{$anchor->id}/overview")->assertOk()
        ->assertJsonPath('counts.members', 2);
    $this->postJson("/api/admin/organizations/{$anchor->id}/members/{$membership->id}/status",
        ['status' => 'suspended', 'reason' => 'Repeated rule breaches in cohort.'])
        ->assertOk()->assertJsonPath('status', 'suspended');

    // Other tenants, platform approvals, global role grants, and rules stay closed.
    $this->getJson("/api/admin/organizations/{$second->id}/overview")->assertForbidden();
    $this->getJson('/api/admin/approvals')->assertForbidden();
    $this->postJson("/api/admin/approvals/role-profiles/{$pendingMentor->id}/decision",
        ['decision' => 'approve', 'reason' => 'Trying to grant a global role.'])->assertForbidden();
    $this->postJson('/api/admin/rules',
        ['title' => 'Local rule', 'body' => 'Body', 'reason' => 'Trying to define platform rules.'])
        ->assertForbidden();
    expect($pendingMentor->fresh()->verification_status)->toBe('pending');

    // Audit visibility is scoped to the tenant: the member action is
    // visible, platform entries from elsewhere are not.
    AuditLog::record($orgAdmin, ['type' => 'platform'], 'admin.role_approved', 'role_profile', $pendingMentor->id, null, 'Elsewhere.');
    $entries = $this->getJson('/api/admin/audit-logs')->assertOk()->json('entries');
    $actions = collect($entries)->pluck('action');
    expect($actions)->toContain('organization.member_suspended')
        ->and($actions)->not->toContain('admin.role_approved');
});

it('records moderation and rule changes with reasons', function () {
    $platform = platformAdmin();
    $target = adminUser('target@brewrise.test');
    asPlatform($this, $platform);

    $this->postJson("/api/admin/users/{$target->id}/status",
        ['status' => 'suspended'])->assertUnprocessable();
    $this->postJson("/api/admin/users/{$target->id}/status",
        ['status' => 'suspended', 'reason' => 'Spam reports confirmed.'])
        ->assertOk()->assertJsonPath('status', 'suspended');
    expect($target->fresh()->status)->toBe('suspended');

    $this->postJson("/api/admin/users/{$platform->id}/status",
        ['status' => 'suspended', 'reason' => 'Self moderation attempt.'])->assertUnprocessable();

    $rule = $this->postJson('/api/admin/rules', [
        'title' => 'Respect the cohort', 'body' => 'Feedback stays specific and kind.',
        'reason' => 'New community standard.',
    ])->assertCreated()->json('rule');
    $this->patchJson("/api/admin/rules/{$rule['id']}", [
        'status' => 'archived', 'reason' => 'Replaced by a clearer rule.',
    ])->assertOk();
    expect(PlatformRule::find($rule['id'])->status)->toBe('archived');
    $this->assertDatabaseHas('audit_logs', ['action' => 'admin.user_suspended', 'reason' => 'Spam reports confirmed.']);
    $this->assertDatabaseHas('audit_logs', ['action' => 'admin.rule_created', 'reason' => 'New community standard.']);
});

it('rejects guests and ordinary members from administration', function () {
    $this->getJson('/api/admin/overview')->assertUnauthorized();
    $this->getJson('/api/admin/audit-logs')->assertUnauthorized();

    $member = adminUser('member@brewrise.test');
    $this->actingAs($member)->getJson('/api/admin/overview')->assertForbidden();
    $this->getJson('/api/admin/approvals')->assertForbidden();
    $this->getJson('/api/admin/audit-logs')->assertForbidden();
});

test('admin workspace origin can log in with a session', function () {
    $admin = platformAdmin();

    $this->withHeaders(['Origin' => 'http://localhost:3004', 'Referer' => 'http://localhost:3004/vi/login'])
        ->postJson('/api/auth/login', ['email' => $admin->email, 'password' => 'password'])
        ->assertOk();
});
