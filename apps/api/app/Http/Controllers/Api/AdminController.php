<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\OrganizationMember;
use App\Models\PlatformRule;
use App\Models\RoleProfile;
use App\Models\User;
use App\Services\ActingContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * BR-009 minimal administration.
 *
 * Platform administration requires the explicit platform acting context;
 * organization administration requires the matching organization context.
 * Scope fails closed: an organization admin can never reach platform
 * approvals, other tenants, global Mentor/Investor grants, or badges.
 * Every decision requires a reason and writes an audit entry carrying
 * the acting context.
 */
class AdminController extends Controller
{
    public function overview(Request $request, ActingContext $contexts): JsonResponse
    {
        $context = $this->platformContext($request, $contexts);

        return response()->json([
            'pending' => [
                'mentors' => RoleProfile::where('role', 'mentor')->where('verification_status', 'pending')->count(),
                'investors' => RoleProfile::where('role', 'investor')->where('verification_status', 'pending')->count(),
                'organizations' => Organization::where('status', 'pending')->count(),
            ],
            'totals' => [
                'users' => User::count(),
                'organizations' => Organization::where('status', 'approved')->count(),
                'audit_entries' => AuditLog::count(),
            ],
            'acting_context' => $context,
        ]);
    }

    public function approvals(Request $request, ActingContext $contexts): JsonResponse
    {
        $this->platformContext($request, $contexts);

        $roles = RoleProfile::query()
            ->whereIn('role', ['mentor', 'investor'])
            ->where('verification_status', 'pending')
            ->with('user:id,name,email')
            ->orderBy('created_at')
            ->get()
            ->map(fn (RoleProfile $profile) => [
                'id' => $profile->id,
                'kind' => $profile->role,
                'name' => $profile->user?->name,
                'email' => $profile->user?->email,
                'user_id' => $profile->user_id,
                'requested_at' => $profile->created_at?->toISOString(),
            ]);

        $organizations = Organization::query()
            ->where('status', 'pending')
            ->orderBy('created_at')
            ->get()
            ->map(fn (Organization $organization) => [
                'id' => $organization->id,
                'kind' => 'organization',
                'name' => $organization->name,
                'email' => null,
                'description' => $organization->description,
                'requested_at' => $organization->created_at?->toISOString(),
            ]);

        return response()->json(['approvals' => $roles->concat($organizations)->values()]);
    }

    public function decideRoleProfile(Request $request, RoleProfile $roleProfile, ActingContext $contexts): JsonResponse
    {
        $context = $this->platformContext($request, $contexts);
        $data = $this->decisionData($request);
        abort_unless(in_array($roleProfile->role, ['mentor', 'investor'], true), 404);
        abort_unless($roleProfile->verification_status === 'pending', 422, 'This request has already been decided.');

        $approved = $data['decision'] === 'approve';
        $roleProfile->update([
            'verification_status' => $approved ? 'verified' : 'rejected',
            'status' => $approved ? 'active' : 'rejected',
            'current_gate' => $approved && $roleProfile->role === 'investor' ? 'verified' : $roleProfile->current_gate,
        ]);

        AuditLog::record($request->user(), $context,
            $approved ? 'admin.role_approved' : 'admin.role_rejected',
            'role_profile', $roleProfile->id,
            ['role' => $roleProfile->role, 'user_id' => $roleProfile->user_id],
            $data['reason']);

        return response()->json(['status' => $roleProfile->verification_status]);
    }

    public function decideOrganization(Request $request, Organization $organization, ActingContext $contexts): JsonResponse
    {
        $context = $this->platformContext($request, $contexts);
        $data = $this->decisionData($request);
        abort_unless(in_array($organization->status, ['pending', 'approved', 'suspended'], true), 422, 'This organization cannot be decided.');

        $approved = $data['decision'] === 'approve';
        $organization->update(['status' => $approved ? 'approved' : ($organization->status === 'pending' ? 'rejected' : 'suspended')]);
        if ($approved) {
            // The applicant admin membership activates with the tenant.
            $organization->members()->where('membership_role', 'organization_admin')
                ->where('status', 'pending')->update(['status' => 'active']);
        }

        AuditLog::record($request->user(), $context,
            $approved ? 'admin.organization_approved' : 'admin.organization_rejected',
            'organization', $organization->id,
            ['slug' => $organization->slug],
            $data['reason']);

        return response()->json(['status' => $organization->status]);
    }

    /** Moderation: suspend or reactivate an account, reason required. */
    public function setUserStatus(Request $request, User $user, ActingContext $contexts): JsonResponse
    {
        $context = $this->platformContext($request, $contexts);
        $data = $request->validate([
            'status' => ['required', 'in:active,suspended'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);
        abort_if($user->id === $request->user()->id, 422, 'An account cannot moderate itself.');

        $user->update(['status' => $data['status']]);
        AuditLog::record($request->user(), $context,
            $data['status'] === 'suspended' ? 'admin.user_suspended' : 'admin.user_reactivated',
            'user', $user->id, null, $data['reason']);

        return response()->json(['status' => $user->status]);
    }

    public function rules(Request $request, ActingContext $contexts): JsonResponse
    {
        $this->platformContext($request, $contexts);

        return response()->json([
            'rules' => PlatformRule::orderBy('id')->get(['id', 'slug', 'title', 'body', 'status', 'updated_at']),
        ]);
    }

    public function storeRule(Request $request, ActingContext $contexts): JsonResponse
    {
        $context = $this->platformContext($request, $contexts);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'body' => ['required', 'string', 'max:2000'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $rule = PlatformRule::create([
            'slug' => Str::slug($data['title']).'-'.Str::lower(Str::random(6)),
            'title' => $data['title'],
            'body' => $data['body'],
            'status' => 'active',
            'updated_by_user_id' => $request->user()->id,
        ]);
        AuditLog::record($request->user(), $context, 'admin.rule_created', 'platform_rule', $rule->id,
            ['slug' => $rule->slug], $data['reason']);

        return response()->json(['rule' => $rule], 201);
    }

    public function updateRule(Request $request, PlatformRule $rule, ActingContext $contexts): JsonResponse
    {
        $context = $this->platformContext($request, $contexts);
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:160'],
            'body' => ['sometimes', 'string', 'max:2000'],
            'status' => ['sometimes', 'in:active,archived'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $rule->update([
            ...collect($data)->only(['title', 'body', 'status'])->all(),
            'updated_by_user_id' => $request->user()->id,
        ]);
        AuditLog::record($request->user(), $context, 'admin.rule_updated', 'platform_rule', $rule->id,
            ['slug' => $rule->slug, 'status' => $rule->status], $data['reason']);

        return response()->json(['rule' => $rule]);
    }

    /**
     * Audit entries. Platform context sees everything; an organization
     * context sees only entries recorded inside that tenant.
     */
    public function auditLogs(Request $request, ActingContext $contexts): JsonResponse
    {
        $context = $contexts->current($request);
        $query = AuditLog::query()->with('actor:id,name,email')->latest('id');

        if (($context['type'] ?? null) === 'platform' && $request->user()->isPlatformAdmin()) {
            // full visibility
        } elseif (($context['type'] ?? null) === 'organization'
            && ($context['membership_role'] ?? null) === 'organization_admin'
            && $this->isOrganizationAdmin($request, (int) ($context['organization_id'] ?? 0))) {
            $organizationId = (int) $context['organization_id'];
            $query->where(function ($inner) use ($organizationId) {
                $inner->where('acting_context->organization_id', $organizationId)
                    ->orWhere(fn ($q) => $q->where('subject_type', 'organization')->where('subject_id', $organizationId));
            });
        } else {
            abort(403, 'Administration scope is not available.');
        }

        if ($action = $request->query('action')) {
            $query->where('action', 'like', '%'.$action.'%');
        }

        return response()->json([
            'entries' => $query->limit(100)->get()->map(fn (AuditLog $entry) => [
                'id' => $entry->id,
                'actor' => $entry->actor?->name,
                'actor_email' => $entry->actor?->email,
                'acting_context' => $entry->acting_context,
                'action' => $entry->action,
                'subject_type' => $entry->subject_type,
                'subject_id' => $entry->subject_id,
                'change_summary' => $entry->change_summary,
                'reason' => $entry->reason,
                'created_at' => $entry->created_at?->toISOString(),
            ]),
        ]);
    }

    /** Organization admin tenant overview: own tenant only. */
    public function organizationOverview(Request $request, Organization $organization, ActingContext $contexts): JsonResponse
    {
        $context = $this->organizationContext($request, $organization, $contexts);

        return response()->json([
            'organization' => $organization->only(['id', 'name', 'slug', 'status', 'description']),
            'counts' => [
                'members' => $organization->members()->where('status', 'active')->count(),
                'paths' => $organization->learningPaths()->count(),
                'cohorts' => $organization->cohorts()->count(),
            ],
            'members' => $organization->members()
                ->with('user:id,name,email,status')
                ->orderBy('membership_role')
                ->get()
                ->map(fn (OrganizationMember $member) => [
                    'id' => $member->id,
                    'membership_role' => $member->membership_role,
                    'status' => $member->status,
                    'user' => $member->user?->only(['id', 'name', 'email', 'status']),
                ]),
            'acting_context' => $context,
        ]);
    }

    /** Organization admin manages membership inside the tenant only. */
    public function setMemberStatus(Request $request, Organization $organization, OrganizationMember $member, ActingContext $contexts): JsonResponse
    {
        $context = $this->organizationContext($request, $organization, $contexts);
        abort_unless($member->organization_id === $organization->id, 404);
        $data = $request->validate([
            'status' => ['required', 'in:active,suspended'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);
        abort_if($member->user_id === $request->user()->id, 422, 'A membership cannot moderate itself.');

        $member->update(['status' => $data['status']]);
        AuditLog::record($request->user(), $context,
            $data['status'] === 'suspended' ? 'organization.member_suspended' : 'organization.member_reactivated',
            'organization', $organization->id,
            ['member_id' => $member->id, 'user_id' => $member->user_id],
            $data['reason']);

        return response()->json(['status' => $member->status]);
    }

    private function decisionData(Request $request): array
    {
        return $request->validate([
            'decision' => ['required', 'in:approve,reject'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);
    }

    private function platformContext(Request $request, ActingContext $contexts): array
    {
        $context = $contexts->current($request);
        abort_unless(($context['type'] ?? null) === 'platform' && $request->user()->isPlatformAdmin(),
            403, 'Platform administration scope is not available.');

        return $context;
    }

    private function organizationContext(Request $request, Organization $organization, ActingContext $contexts): array
    {
        $context = $contexts->current($request);
        $matches = ($context['type'] ?? null) === 'organization'
            && (int) ($context['organization_id'] ?? 0) === $organization->id
            && ($context['membership_role'] ?? null) === 'organization_admin'
            && $this->isOrganizationAdmin($request, $organization->id);
        abort_unless($matches, 403, 'The organization scope is not available.');

        return $context;
    }

    private function isOrganizationAdmin(Request $request, int $organizationId): bool
    {
        return $organizationId > 0 && $request->user()->organizationMemberships()
            ->where('organization_id', $organizationId)
            ->where('membership_role', 'organization_admin')
            ->where('status', 'active')
            ->exists();
    }
}
