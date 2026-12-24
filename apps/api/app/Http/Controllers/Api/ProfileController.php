<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\BadgeAward;
use App\Models\Project;
use App\Models\User;
use App\Models\UserProfile;
use App\Services\ActingContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * BR-008 public profiles.
 *
 * Visibility: public = limited preview for guests (name, headline, avatar
 * role) and full profile for signed-in users, members = any signed-in
 * user, private = owner only. A private profile answers 404 to everyone
 * else so its existence is not confirmed; a members-only profile answers
 * 403 to guests. Editing is owner-only, strictly — a platform admin cannot
 * edit someone else's profile through this surface.
 */
class ProfileController extends Controller
{
    public function show(Request $request, User $user): JsonResponse
    {
        [$viewer, $isOwner] = $this->authorizeView($request, $user);

        return response()->json(['data' => $this->payload($user, $isOwner, $viewer)]);
    }

    public function update(Request $request, User $user, ActingContext $contexts): JsonResponse
    {
        $viewer = $request->user();
        abort_unless($viewer && $viewer->id === $user->id, 403, 'Only the profile owner can edit this profile.');

        $data = $request->validate([
            'headline' => 'sometimes|nullable|string|max:255',
            'introduction' => 'sometimes|nullable|string|max:5000',
            'visibility' => 'sometimes|in:'.implode(',', UserProfile::VISIBILITIES),
        ]);

        $profile = $user->profile()->firstOrCreate([]);
        $previousVisibility = $profile->visibility ?? 'public';
        $profile->fill($data)->save();

        AuditLog::record($viewer, $contexts->current($request), 'profile.updated', 'user', $user->id, [
            'fields' => array_keys($data),
            'visibility_from' => $previousVisibility,
            'visibility_to' => $profile->visibility ?? 'public',
        ]);

        return response()->json(['data' => $this->payload($user->fresh(), true, $viewer)]);
    }

    public function storeCredential(Request $request, User $user, ActingContext $contexts): JsonResponse
    {
        $viewer = $request->user();
        abort_unless($viewer && $viewer->id === $user->id, 403, 'Only the profile owner can add credentials.');

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'issuer' => 'required|string|max:255',
            'issued_on' => 'nullable|date',
        ]);

        // External credentials are always self-declared here; a client-sent
        // trust_label (or user_id) is ignored, never trusted.
        $credential = $user->externalCredentials()->create([
            'title' => $data['title'],
            'issuer' => $data['issuer'],
            'issued_on' => $data['issued_on'] ?? null,
            'trust_label' => 'self_declared',
        ]);

        AuditLog::record($viewer, $contexts->current($request), 'profile.credential_added', 'user', $user->id, [
            'credential_id' => $credential->id,
            'title' => $credential->title,
            'issuer' => $credential->issuer,
        ]);

        return response()->json(['data' => $this->credentialPayload($credential)], 201);
    }

    public function showBadge(Request $request, User $user, BadgeAward $badgeAward): JsonResponse
    {
        abort_unless($badgeAward->user_id === $user->id, 404);
        [$viewer] = $this->authorizeView($request, $user);
        abort_unless($viewer, 403, 'Sign in to view the full profile.');

        $badgeAward->loadMissing('definition', 'evidence.confirmedBy:id,name');

        return response()->json(['data' => [
            ...$this->badgePayload($badgeAward),
            'user' => ['id' => $user->id, 'name' => $user->name],
        ]]);
    }

    /** @return array{0: ?User, 1: bool} viewer and whether the viewer owns the profile */
    private function authorizeView(Request $request, User $user): array
    {
        // Session (stateful SPA) first, bearer token as fallback.
        $viewer = $request->user() ?? $request->user('sanctum');
        $isOwner = $viewer !== null && $viewer->id === $user->id;
        $visibility = $this->visibility($user);

        if ($visibility === 'private' && ! $isOwner) {
            abort(404);
        }
        if ($visibility === 'members' && ! $viewer) {
            abort(403, 'This profile is visible to signed-in members only.');
        }

        return [$viewer, $isOwner];
    }

    private function visibility(User $user): string
    {
        $visibility = $user->profile?->visibility;

        return in_array($visibility, UserProfile::VISIBILITIES, true) ? $visibility : 'public';
    }

    private function payload(User $user, bool $isOwner, ?User $viewer = null): array
    {
        $profile = $user->profile;

        // Guests only ever receive a limited preview of a public profile.
        // Full sections require sign-in, enforced here in the payload —
        // never by hiding data the API already sent.
        if (! $viewer) {
            return [
                'id' => $user->id,
                'name' => $user->name,
                'headline' => $profile?->headline,
                'introduction' => null,
                'visibility' => $this->visibility($user),
                'access' => 'preview',
                'primary_role' => $user->roleProfiles()
                    ->where('status', 'active')->orderBy('id')->value('role'),
                'roles' => [],
                'organizations' => [],
                'projects' => [],
                'badges' => [],
                'credentials' => [],
                'journey' => [],
                'is_owner' => false,
                'can_edit' => false,
            ];
        }

        $projects = Project::whereHas('members', fn ($q) => $q
                ->where('user_id', $user->id)->where('status', 'active'))
            ->when(! $isOwner, fn ($q) => $q->where('visibility', 'public'))
            ->latest('updated_at')
            ->get(['id', 'name', 'stage', 'visibility']);

        $badges = $user->badgeAwards()
            ->with('definition', 'evidence.confirmedBy:id,name')
            ->orderByDesc('awarded_at')->orderByDesc('id')
            ->get();

        $journey = collect();
        foreach ($user->evidenceItems()->where('status', 'recorded')->get() as $evidence) {
            $occurredAt = $evidence->occurred_at ?? $evidence->created_at;
            $journey->push([
                'id' => $evidence->id,
                'kind' => $evidence->kind,
                'title' => $evidence->title,
                'occurred_at' => $occurredAt?->toISOString(),
                'trust_label' => $evidence->trust_label,
                '_ts' => $occurredAt?->timestamp ?? 0,
            ]);
        }
        foreach ($badges as $award) {
            $journey->push([
                'id' => $award->id,
                'kind' => 'badge_awarded',
                'title' => $award->definition?->title,
                'occurred_at' => $award->awarded_at?->toISOString(),
                'trust_label' => $award->trust_label,
                '_ts' => $award->awarded_at?->timestamp ?? 0,
            ]);
        }

        return [
            'id' => $user->id,
            'name' => $user->name,
            'headline' => $profile?->headline,
            'introduction' => $profile?->introduction,
            'visibility' => $this->visibility($user),
            'access' => 'full',
            'primary_role' => $user->roleProfiles()
                ->where('status', 'active')->orderBy('id')->value('role'),
            'roles' => $user->roleProfiles()->orderBy('id')->get()
                ->map(fn ($role) => [
                    'role' => $role->role,
                    'status' => $role->status,
                    'verification_status' => $role->verification_status,
                    'current_gate' => $role->current_gate,
                ])->all(),
            'organizations' => $user->organizationMemberships()
                ->where('status', 'active')
                ->with('organization:id,name,slug')
                ->orderBy('id')->get()
                ->filter(fn ($membership) => $membership->organization !== null)
                ->map(fn ($membership) => [
                    'id' => $membership->organization->id,
                    'name' => $membership->organization->name,
                    'slug' => $membership->organization->slug,
                    'membership_role' => $membership->membership_role,
                ])->values()->all(),
            'projects' => $projects
                ->map(fn (Project $project) => [
                    'id' => $project->id,
                    'name' => $project->name,
                    'stage' => $project->stage,
                    'visibility' => $project->visibility,
                ])->all(),
            'badges' => $badges->map(fn (BadgeAward $award) => $this->badgePayload($award))->all(),
            'credentials' => $user->externalCredentials()
                ->orderByRaw('issued_on IS NULL')
                ->orderByDesc('issued_on')->orderByDesc('id')
                ->get()
                ->map(fn ($credential) => $this->credentialPayload($credential))->all(),
            'journey' => $journey->sortByDesc('_ts')->values()
                ->map(fn (array $entry) => collect($entry)->except('_ts')->all())->all(),
            'is_owner' => $isOwner,
            'can_edit' => $isOwner,
        ];
    }

    private function badgePayload(BadgeAward $award): array
    {
        $evidence = $award->evidence;

        return [
            'id' => $award->id,
            'code' => $award->definition?->code,
            'title' => $award->definition?->title,
            'description' => $award->definition?->description,
            'trust_label' => $award->trust_label,
            'awarded_at' => $award->awarded_at?->toISOString(),
            'evidence' => $evidence ? [
                'id' => $evidence->id,
                'title' => $evidence->title,
                'kind' => $evidence->kind,
                'trust_label' => $evidence->trust_label,
                'confirmed_by' => $evidence->confirmedBy ? [
                    'id' => $evidence->confirmedBy->id,
                    'name' => $evidence->confirmedBy->name,
                ] : null,
            ] : null,
        ];
    }

    private function credentialPayload($credential): array
    {
        return [
            'id' => $credential->id,
            'title' => $credential->title,
            'issuer' => $credential->issuer,
            'trust_label' => $credential->trust_label,
            'issued_on' => $credential->issued_on?->format('Y-m-d'),
        ];
    }
}
