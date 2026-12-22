<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Services\ActingContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OrganizationMemberController extends Controller
{
    public function index(Request $request, Organization $organization, ActingContext $contexts): JsonResponse
    {
        $context = $contexts->current($request);
        $isOrganizationAdmin = ($context['type'] ?? null) === 'organization'
            && (int) ($context['organization_id'] ?? 0) === $organization->id
            && ($context['membership_role'] ?? null) === 'organization_admin'
            && $request->user()->organizationMemberships()
                ->where('organization_id', $organization->id)
                ->where('membership_role', 'organization_admin')
                ->where('status', 'active')
                ->exists();
        $isPlatformContext = ($context['type'] ?? null) === 'platform' && $request->user()->isPlatformAdmin();

        abort_unless($isOrganizationAdmin || $isPlatformContext, 403, 'The organization scope is not available.');

        AuditLog::record($request->user(), $context, 'organization.members_viewed', 'organization', $organization->id);

        return response()->json([
            'organization' => $organization->only(['id', 'name', 'slug', 'status']),
            'members' => $organization->members()
                ->where('status', 'active')
                ->with('user:id,name,email')
                ->orderBy('membership_role')
                ->get(),
        ]);
    }
}
