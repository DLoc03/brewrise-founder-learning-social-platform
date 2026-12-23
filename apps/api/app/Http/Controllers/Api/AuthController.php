<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\User;
use App\Services\ActingContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)],
            'locale' => ['nullable', 'in:en,vi'],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'locale' => $data['locale'] ?? 'en',
        ]);
        $user->profile()->create([]);
        $user->roleProfiles()->create(['role' => 'learner', 'current_gate' => 'starting']);

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $request->session()->put(ActingContext::SESSION_KEY, ['type' => 'personal']);
        AuditLog::record($user, ['type' => 'personal'], 'auth.registered', 'user', $user->id);

        return response()->json(['user' => $this->payload($request, $user)], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('web')->attempt($data)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials do not match the records.'],
            ]);
        }

        $user = Auth::guard('web')->user();
        if ($user->status !== 'active') {
            Auth::guard('web')->logout();
            throw ValidationException::withMessages(['email' => ['The account is not active.']]);
        }

        $request->session()->regenerate();
        $request->session()->put(ActingContext::SESSION_KEY, ['type' => 'personal']);
        AuditLog::record($user, ['type' => 'personal'], 'auth.logged_in', 'user', $user->id);

        return response()->json(['user' => $this->payload($request, $user)]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        AuditLog::record($user, app(ActingContext::class)->current($request), 'auth.logged_out', 'user', $user?->id);
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['status' => 'ok']);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $this->payload($request, $request->user())]);
    }

    public function switchContext(Request $request, ActingContext $contexts): JsonResponse
    {
        $data = $request->validate([
            'type' => ['required', 'string'],
            'role' => ['nullable', 'string'],
            'organization_id' => ['nullable', 'integer'],
            'membership_role' => ['nullable', 'string'],
        ]);

        $context = $contexts->validate($request->user(), $data);
        $request->session()->put(ActingContext::SESSION_KEY, $context);
        AuditLog::record($request->user(), $context, 'auth.context_switched', 'user', $request->user()->id, $context);

        return response()->json(['acting_context' => $context]);
    }

    private function payload(Request $request, User $user): array
    {
        // Column-limited eager loads: /auth/me runs on every page, so the
        // payload carries only fields the interface reads.
        $user->load([
            'profile:id,user_id,headline,introduction,avatar_path,cover_path,section_visibility',
            'roleProfiles' => fn ($query) => $query
                ->select('id', 'user_id', 'role', 'verification_status', 'current_gate')
                ->where('status', 'active')->orderBy('role'),
            'organizationMemberships' => fn ($query) => $query
                ->select('id', 'user_id', 'organization_id', 'membership_role', 'status')
                ->where('status', 'active')
                ->with('organization:id,name,slug')
                ->orderBy('organization_id'),
        ]);

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'locale' => $user->locale,
            'status' => $user->status,
            'profile' => $user->profile,
            'role_profiles' => $user->roleProfiles,
            'organization_memberships' => $user->organizationMemberships,
            'is_platform_admin' => $user->isPlatformAdmin(),
            'acting_context' => app(ActingContext::class)->current($request),
        ];
    }
}
