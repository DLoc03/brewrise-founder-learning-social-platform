<?php

use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->withHeaders(['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/en']);
});

function makeUser(string $email): User
{
    $user = User::create([
        'name' => 'Sample User',
        'email' => $email,
        'password' => Hash::make('password'),
        'locale' => 'en',
        'status' => 'active',
    ]);
    $user->profile()->create([]);

    return $user;
}

function makeOrganization(string $slug): Organization
{
    return Organization::create(['name' => $slug, 'slug' => $slug, 'status' => 'approved']);
}

it('rejects guests with 401', function () {
    $organization = makeOrganization('anchor');
    $this->getJson('/api/auth/me')->assertUnauthorized();
    $this->getJson("/api/organizations/{$organization->id}/members")->assertUnauthorized();
});

it('registers a learner identity and returns role profiles', function () {
    $this->postJson('/api/auth/register', [
        'name' => 'New Learner',
        'email' => 'new@brewrise.test',
        'password' => 'password',
        'password_confirmation' => 'password',
        'locale' => 'vi',
    ])->assertCreated()
        ->assertJsonPath('user.email', 'new@brewrise.test')
        ->assertJsonPath('user.role_profiles.0.role', 'learner');

    $this->getJson('/api/auth/me')->assertOk()->assertJsonPath('user.locale', 'vi');
});

it('logs in with session credentials and logs out', function () {
    makeUser('learner@brewrise.test');
    $this->postJson('/api/auth/login', ['email' => 'learner@brewrise.test', 'password' => 'password'])
        ->assertOk()->assertJsonPath('user.email', 'learner@brewrise.test');
    $this->postJson('/api/auth/logout')->assertOk();
    auth()->forgetGuards();
    $this->getJson('/api/auth/me')->assertUnauthorized();
});

it('allows an organization admin to read only the administered tenant', function () {
    $anchor = makeOrganization('anchor');
    $second = makeOrganization('second');
    $admin = makeUser('admin@brewrise.test');
    $admin->organizationMemberships()->create(['organization_id' => $anchor->id, 'membership_role' => 'organization_admin', 'status' => 'active']);

    $this->actingAs($admin)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $anchor->id, 'membership_role' => 'organization_admin'])
        ->assertOk();

    $this->getJson("/api/organizations/{$anchor->id}/members")->assertOk();
    $this->getJson("/api/organizations/{$second->id}/members")->assertForbidden();
});

it('rejects forged organization and platform contexts', function () {
    $anchor = makeOrganization('anchor');
    $outsider = makeUser('outsider@brewrise.test');

    $this->actingAs($outsider)
        ->postJson('/api/auth/context', ['type' => 'organization', 'organization_id' => $anchor->id, 'membership_role' => 'organization_admin'])
        ->assertUnprocessable();

    $this->postJson('/api/auth/context', ['type' => 'platform'])->assertUnprocessable();
    $this->getJson("/api/organizations/{$anchor->id}/members")->assertForbidden();
});

it('requires the platform context for platform administration access', function () {
    $anchor = makeOrganization('anchor');
    $platform = makeUser('platform@brewrise.test');
    $platform->platformAdmin()->create(['status' => 'active']);

    $this->actingAs($platform)->getJson("/api/organizations/{$anchor->id}/members")->assertForbidden();

    $this->postJson('/api/auth/context', ['type' => 'platform'])->assertOk()
        ->assertJsonPath('acting_context.type', 'platform');
    $this->getJson("/api/organizations/{$anchor->id}/members")->assertOk();

    $this->assertDatabaseHas('audit_logs', ['action' => 'organization.members_viewed', 'actor_user_id' => $platform->id]);
});
