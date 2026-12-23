<?php

namespace App\Services;

use App\Models\RoleProfile;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ActingContext
{
    public const SESSION_KEY = 'acting_context';

    /** Validate a client-requested context against stored relationships. */
    public function validate(User $user, array $input): array
    {
        $type = $input['type'] ?? null;

        return match ($type) {
            'personal' => ['type' => 'personal'],
            'role' => $this->roleContext($user, $input),
            'organization' => $this->organizationContext($user, $input),
            'platform' => $this->platformContext($user),
            default => throw ValidationException::withMessages([
                'type' => ['The acting context type is not supported.'],
            ]),
        };
    }

    public function current(Request $request): array
    {
        $context = $request->hasSession() ? $request->session()->get(self::SESSION_KEY) : null;

        return is_array($context) ? $context : ['type' => 'personal'];
    }

    private function roleContext(User $user, array $input): array
    {
        $role = $input['role'] ?? null;
        $exists = is_string($role)
            && in_array($role, RoleProfile::ROLES, true)
            && $user->roleProfiles()->where('role', $role)->where('status', 'active')->exists();

        if (! $exists) {
            throw ValidationException::withMessages(['role' => ['The requested role context is not available.']]);
        }

        return ['type' => 'role', 'role' => $role];
    }

    private function organizationContext(User $user, array $input): array
    {
        $organizationId = $input['organization_id'] ?? null;
        $membershipRole = $input['membership_role'] ?? null;
        $membership = is_numeric($organizationId) && is_string($membershipRole)
            ? $user->organizationMemberships()
                ->where('organization_id', (int) $organizationId)
                ->where('membership_role', $membershipRole)
                ->where('status', 'active')
                ->first()
            : null;

        if (! $membership) {
            throw ValidationException::withMessages([
                'organization_id' => ['The requested organization context is not available.'],
            ]);
        }

        return [
            'type' => 'organization',
            'organization_id' => $membership->organization_id,
            'membership_role' => $membership->membership_role,
        ];
    }

    private function platformContext(User $user): array
    {
        if (! $user->isPlatformAdmin()) {
            throw ValidationException::withMessages(['type' => ['The platform context is not available.']]);
        }

        return ['type' => 'platform'];
    }
}
