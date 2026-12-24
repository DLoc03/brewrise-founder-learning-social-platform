<?php
use App\Models\{AuditLog, BadgeAward, BadgeDefinition, EvidenceItem, ExternalCredential, Organization, Project, User};
use App\Services\BadgeAwarder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);
beforeEach(fn () => $this->withHeaders(['Origin' => 'http://localhost:3003', 'Referer' => 'http://localhost:3003/en']));

function profUser(string $name, string $visibility = 'public', ?string $role = null): User
{
    $u = User::create(['name' => $name, 'email' => strtolower(str_replace(' ', '-', $name)).'-'.uniqid().'@brewrise.test',
        'password' => Hash::make('password'), 'locale' => 'en', 'status' => 'active']);
    $u->profile()->create(['headline' => $name.' headline', 'introduction' => 'About '.$name, 'visibility' => $visibility]);
    if ($role) {
        $u->roleProfiles()->create(['role' => $role, 'status' => 'active', 'verification_status' => 'verified', 'current_gate' => 'starting']);
    }
    return $u;
}

function profBadge(User $user, ?User $confirmedBy = null): BadgeAward
{
    $definition = BadgeDefinition::create(['code' => 'path_completed', 'title' => 'Path Completed',
        'description' => 'Completed a foundation learning path.']);
    $evidence = EvidenceItem::create(['user_id' => $user->id, 'subject_type' => 'learning_path', 'subject_id' => 1,
        'kind' => 'learning_path_completed', 'title' => 'Learning path completed: Founder Foundations',
        'trust_label' => 'system_recorded', 'status' => 'recorded',
        'confirmed_by_user_id' => $confirmedBy?->id, 'occurred_at' => now()->subDays(2)]);
    return BadgeAward::create(['user_id' => $user->id, 'badge_definition_id' => $definition->id,
        'evidence_item_id' => $evidence->id, 'trust_label' => 'system_recorded', 'awarded_at' => now()->subDay()]);
}

it('lets the owner edit headline, introduction and visibility, with an audit log', function () {
    $owner = profUser('Owner', 'public', 'learner');

    $this->actingAs($owner, 'sanctum')->patchJson("/api/profiles/{$owner->id}", [
        'headline' => 'Founder in progress', 'introduction' => 'New intro.', 'visibility' => 'members',
    ])->assertOk()
        ->assertJsonPath('data.headline', 'Founder in progress')
        ->assertJsonPath('data.introduction', 'New intro.')
        ->assertJsonPath('data.visibility', 'members')
        ->assertJsonPath('data.is_owner', true)
        ->assertJsonPath('data.can_edit', true);

    expect($owner->profile->fresh()->visibility)->toBe('members')
        ->and(AuditLog::where('action', 'profile.updated')->where('actor_user_id', $owner->id)->exists())->toBeTrue();

    $this->actingAs($owner, 'sanctum')->patchJson("/api/profiles/{$owner->id}", ['visibility' => 'everyone'])
        ->assertUnprocessable();
});

it('forbids editing another user profile, including for a platform admin', function () {
    $owner = profUser('Owner');
    $other = profUser('Other');
    $admin = profUser('Admin');
    $admin->platformAdmin()->create(['status' => 'active']);

    $this->actingAs($other, 'sanctum')->patchJson("/api/profiles/{$owner->id}", ['headline' => 'Hijacked'])
        ->assertForbidden();
    $this->actingAs($admin, 'sanctum')->patchJson("/api/profiles/{$owner->id}", ['headline' => 'Admin edit'])
        ->assertForbidden();
    expect($owner->profile->fresh()->headline)->toBe('Owner headline');
});

it('shows guests only a limited preview and signed-in users the full public profile', function () {
    $mentor = profUser('Mentor');
    $owner = profUser('Owner', 'public', 'learner');
    $org = Organization::create(['name' => 'Anchor', 'slug' => 'anchor-'.uniqid(), 'status' => 'approved']);
    $owner->organizationMemberships()->create(['organization_id' => $org->id, 'membership_role' => 'learner', 'status' => 'active']);
    profBadge($owner, $mentor);
    $owner->externalCredentials()->create(['title' => 'Workshop Certificate', 'issuer' => 'Startup School Online',
        'trust_label' => 'self_declared', 'issued_on' => '2026-11-15']);

    // Guest: preview only — no introduction or full sections in payload.
    $this->getJson("/api/profiles/{$owner->id}")->assertOk()
        ->assertJsonPath('data.name', 'Owner')
        ->assertJsonPath('data.headline', 'Owner headline')
        ->assertJsonPath('data.access', 'preview')
        ->assertJsonPath('data.primary_role', 'learner')
        ->assertJsonPath('data.introduction', null)
        ->assertJsonPath('data.roles', [])
        ->assertJsonPath('data.organizations', [])
        ->assertJsonPath('data.badges', [])
        ->assertJsonPath('data.credentials', [])
        ->assertJsonPath('data.journey', [])
        ->assertJsonPath('data.is_owner', false)
        ->assertJsonPath('data.can_edit', false);

    // Signed-in visitor: full profile.
    $this->actingAs($mentor, 'sanctum')->getJson("/api/profiles/{$owner->id}")->assertOk()
        ->assertJsonPath('data.name', 'Owner')
        ->assertJsonPath('data.access', 'full')
        ->assertJsonPath('data.visibility', 'public')
        ->assertJsonPath('data.roles.0.role', 'learner')
        ->assertJsonPath('data.organizations.0.name', 'Anchor')
        ->assertJsonPath('data.organizations.0.membership_role', 'learner')
        ->assertJsonPath('data.badges.0.code', 'path_completed')
        ->assertJsonPath('data.badges.0.trust_label', 'system_recorded')
        ->assertJsonPath('data.badges.0.evidence.confirmed_by.name', 'Mentor')
        ->assertJsonPath('data.credentials.0.trust_label', 'self_declared')
        ->assertJsonPath('data.credentials.0.issued_on', '2026-11-15')
        ->assertJsonPath('data.journey.0.kind', 'badge_awarded')
        ->assertJsonPath('data.journey.1.kind', 'learning_path_completed')
        ->assertJsonPath('data.is_owner', false)
        ->assertJsonPath('data.can_edit', false);
});

it('hides members-only profiles from guests and private profiles from everyone but the owner', function () {
    $members = profUser('Members Only', 'members');
    $private = profUser('Private', 'private');
    $other = profUser('Other');

    $this->getJson("/api/profiles/{$members->id}")->assertForbidden();
    $this->getJson("/api/profiles/{$private->id}")->assertNotFound();

    $this->actingAs($other, 'sanctum')->getJson("/api/profiles/{$members->id}")->assertOk()
        ->assertJsonPath('data.is_owner', false);
    $this->actingAs($other, 'sanctum')->getJson("/api/profiles/{$private->id}")->assertNotFound();

    $this->actingAs($private, 'sanctum')->getJson("/api/profiles/{$private->id}")->assertOk()
        ->assertJsonPath('data.visibility', 'private')
        ->assertJsonPath('data.is_owner', true);
});

it('shows only public projects to visitors and all own projects to the owner', function () {
    $owner = profUser('Owner');
    foreach ([['Public Project', 'public'], ['Private Project', 'private']] as [$name, $visibility]) {
        $project = Project::create(['name' => $name, 'slug' => strtolower(str_replace(' ', '-', $name)).'-'.uniqid(),
            'visibility' => $visibility, 'stage' => 'building']);
        $project->members()->create(['user_id' => $owner->id, 'role' => 'founder', 'status' => 'active']);
    }

    $guestProjects = $this->getJson("/api/profiles/{$owner->id}")->assertOk()->json('data.projects');
    expect($guestProjects)->toBe([]);

    $visitor = profUser('Visitor');
    $visitorProjects = $this->actingAs($visitor, 'sanctum')->getJson("/api/profiles/{$owner->id}")->assertOk()->json('data.projects');
    expect(collect($visitorProjects)->pluck('name')->all())->toBe(['Public Project']);

    $ownProjects = $this->actingAs($owner, 'sanctum')->getJson("/api/profiles/{$owner->id}")->assertOk()->json('data.projects');
    expect(collect($ownProjects)->pluck('name')->sort()->values()->all())
        ->toBe(['Private Project', 'Public Project']);
});

it('forces external credentials to self_declared and only lets the owner add them', function () {
    $owner = profUser('Owner');
    $other = profUser('Other');

    $this->postJson("/api/profiles/{$owner->id}/credentials", ['title' => 'X', 'issuer' => 'Y'])
        ->assertUnauthorized();

    $this->actingAs($other, 'sanctum')->postJson("/api/profiles/{$owner->id}/credentials",
        ['title' => 'Fake', 'issuer' => 'Nowhere'])->assertForbidden();
    expect(ExternalCredential::count())->toBe(0);

    $this->actingAs($owner, 'sanctum')->postJson("/api/profiles/{$owner->id}/credentials", [
        'title' => 'Angel Investing Basics', 'issuer' => 'Investor Education Forum',
        'issued_on' => '2026-09-11', 'trust_label' => 'system_recorded', 'user_id' => $other->id,
    ])->assertCreated()
        ->assertJsonPath('data.trust_label', 'self_declared')
        ->assertJsonPath('data.issued_on', '2026-09-11');

    $credential = ExternalCredential::first();
    expect($credential->user_id)->toBe($owner->id)
        ->and($credential->trust_label)->toBe('self_declared');

    $this->actingAs($owner, 'sanctum')->postJson("/api/profiles/{$owner->id}/credentials", ['title' => 'No issuer'])
        ->assertUnprocessable();
});

it('serves badge provenance with its trust label, respecting profile visibility', function () {
    $mentor = profUser('Mentor');
    $owner = profUser('Owner');
    $award = profBadge($owner, $mentor);
    $other = profUser('Other');

    $this->getJson("/api/profiles/{$owner->id}/badges/{$award->id}")->assertForbidden();
    $this->actingAs($other, 'sanctum')->getJson("/api/profiles/{$owner->id}/badges/{$award->id}")->assertOk()
        ->assertJsonPath('data.code', 'path_completed')
        ->assertJsonPath('data.trust_label', 'system_recorded')
        ->assertJsonPath('data.evidence.kind', 'learning_path_completed')
        ->assertJsonPath('data.evidence.trust_label', 'system_recorded')
        ->assertJsonPath('data.evidence.confirmed_by.name', 'Mentor')
        ->assertJsonPath('data.user.name', 'Owner');

    // The same award under another user's profile does not exist there.
    $this->getJson("/api/profiles/{$other->id}/badges/{$award->id}")->assertNotFound();

    $owner->profile->update(['visibility' => 'private']);
    $this->getJson("/api/profiles/{$owner->id}/badges/{$award->id}")->assertNotFound();
    $this->actingAs($other, 'sanctum')->getJson("/api/profiles/{$owner->id}/badges/{$award->id}")->assertNotFound();
    $this->actingAs($owner, 'sanctum')->getJson("/api/profiles/{$owner->id}/badges/{$award->id}")->assertOk();
});

it('backfills badges from evidence idempotently', function () {
    $founder = profUser('Founder', 'public', 'learner');
    $mentor = profUser('Mentor', 'public', 'mentor');
    $instructor = profUser('Instructor', 'public', 'instructor');

    EvidenceItem::create(['user_id' => $founder->id, 'subject_type' => 'learning_path', 'subject_id' => 1,
        'kind' => 'learning_path_completed', 'title' => 'Learning path completed: Founder Foundations',
        'trust_label' => 'system_recorded', 'status' => 'recorded', 'occurred_at' => now()->subDays(10)]);
    // A self-declared completion claim must not earn the badge.
    $claimer = profUser('Claimer');
    EvidenceItem::create(['user_id' => $claimer->id, 'subject_type' => 'learning_path', 'subject_id' => 1,
        'kind' => 'learning_path_completed', 'title' => 'I finished, trust me',
        'trust_label' => 'self_declared', 'status' => 'recorded', 'occurred_at' => now()->subDays(9)]);

    $project = Project::create(['name' => 'Studio Ledger', 'slug' => 'studio-'.uniqid(),
        'visibility' => 'public', 'stage' => 'funded', 'pitch_status' => 'funded']);
    $project->members()->create(['user_id' => $founder->id, 'role' => 'founder', 'status' => 'active']);
    $project->evidence()->create(['user_id' => $founder->id, 'subject_type' => 'project', 'subject_id' => $project->id,
        'kind' => 'problem_evidence', 'title' => 'Eight studio interviews',
        'trust_label' => 'confirmed_by_related_party', 'status' => 'recorded',
        'confirmed_by_user_id' => $instructor->id, 'occurred_at' => now()->subDays(8)]);
    $project->feedback()->create(['author_user_id' => $mentor->id, 'author_role' => 'mentor',
        'kind' => 'pitch_ready', 'body' => 'Ready to pitch.', 'status' => 'open']);

    $awarder = app(BadgeAwarder::class);
    $awarder->backfill();
    $awarder->backfill();

    expect(BadgeDefinition::count())->toBe(4)
        ->and($founder->badgeAwards()->count())->toBe(3)
        ->and($founder->badgeAwards()->whereHas('definition', fn ($q) => $q->where('code', 'path_completed'))
            ->where('trust_label', 'system_recorded')->count())->toBe(1)
        ->and($founder->badgeAwards()->whereHas('definition', fn ($q) => $q->where('code', 'founder_ready'))->count())->toBe(1)
        ->and($founder->badgeAwards()->whereHas('definition', fn ($q) => $q->where('code', 'funded'))->count())->toBe(1)
        ->and($mentor->badgeAwards()->whereHas('definition', fn ($q) => $q->where('code', 'mentor_feedback'))
            ->where('trust_label', 'confirmed_by_related_party')->count())->toBe(1)
        ->and($instructor->badgeAwards()->count())->toBe(0)
        ->and($claimer->badgeAwards()->count())->toBe(0);
});

it('marks only the signed-in owner as able to edit their own profile', function () {
    $owner = profUser('Owner');
    $other = profUser('Other');

    $this->actingAs($owner, 'sanctum')->getJson("/api/profiles/{$owner->id}")->assertOk()
        ->assertJsonPath('data.access', 'full')
        ->assertJsonPath('data.is_owner', true)
        ->assertJsonPath('data.can_edit', true);
    $this->actingAs($other, 'sanctum')->getJson("/api/profiles/{$owner->id}")->assertOk()
        ->assertJsonPath('data.is_owner', false)
        ->assertJsonPath('data.can_edit', false);
});
