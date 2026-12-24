<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{AuditLog,ConnectionEvent,InvestmentCommitment,InvestorConnection,Project,User,UserNotification};
use App\Services\{ActingContext,BadgeAwarder};
use Illuminate\Http\{JsonResponse,Request};

class InvestmentController extends Controller
{
    /** Founder-ready public projects for verified investors, with own connection state. */
    public function discover(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->verifiedInvestor($user), 403, 'A verified investor account is required.');
        $projects = Project::where('visibility', 'public')->whereIn('stage', ['founder_ready', 'funded'])
            ->with('organization:id,name,slug')->latest()->get();
        // Batch-load own connections and memberships instead of two queries
        // per project (N+1 grows with every Founder-ready project).
        $connections = InvestorConnection::where('investor_user_id', $user->id)
            ->whereIn('project_id', $projects->pluck('id'))->with('commitments')
            ->get()->keyBy('project_id');
        $ownProjectIds = $user->projectMemberships()
            ->where('status', 'active')->whereIn('project_id', $projects->pluck('id'))
            ->pluck('project_id')->flip();
        $projects = $projects->map(function (Project $p) use ($connections, $ownProjectIds) {
            $data = $p->toArray();
            $data['my_connection'] = $connections->get($p->id);
            $data['is_own_project'] = $ownProjectIds->has($p->id);
            return $data;
        });
        return response()->json(['projects' => $projects]);
    }

    public function requestConnection(Request $request, Project $project, ActingContext $contexts): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->verifiedInvestor($user), 403, 'A verified investor account is required.');
        abort_unless($project->visibility === 'public' && in_array($project->stage, ['founder_ready', 'funded'], true),
            422, 'Only Founder-ready public projects can receive investor connection requests.');
        abort_if($project->isMember($user), 422, 'Investors cannot connect to their own project.');
        $data = $request->validate(['message' => 'nullable|string|max:1000']);
        $existing = InvestorConnection::where('project_id', $project->id)->where('investor_user_id', $user->id)->first();
        abort_if($existing && in_array($existing->status, ['pending', 'accepted'], true),
            422, 'A connection request already exists for this project.');
        $connection = InvestorConnection::updateOrCreate(
            ['project_id' => $project->id, 'investor_user_id' => $user->id],
            ['status' => 'pending', 'message' => $data['message'] ?? null,
             'responded_by_user_id' => null, 'responded_at' => null]
        );
        $this->event('investor_connection', $connection->id, $user, $existing?->status, 'pending');
        $this->audit($request, $contexts, 'investor_connection.requested', $connection);
        foreach ($project->members()->where('status', 'active')->pluck('user_id') as $memberId) {
            $this->notify($memberId, 'connection_requested', 'New investor connection request',
                $user->name.' wants to connect with '.$project->name.'.', 'investor_connection', $connection->id);
        }
        return response()->json(['connection' => $this->presentConnection($connection)], 201);
    }

    /** Connections where the user is the investor, plus requests to projects the user founded. */
    public function connections(Request $request): JsonResponse
    {
        $user = $request->user();
        $asInvestor = InvestorConnection::where('investor_user_id', $user->id)
            ->with('project.organization:id,name,slug', 'commitments')->latest()->get();
        $incoming = InvestorConnection::whereHas('project.members',
                fn ($q) => $q->where('user_id', $user->id)->where('status', 'active'))
            ->with('project.organization:id,name,slug', 'investor:id,name,email', 'commitments')->latest()->get();
        $events = ConnectionEvent::where('subject_type', 'investor_connection')
            ->whereIn('subject_id', $asInvestor->pluck('id')->merge($incoming->pluck('id'))->unique())
            ->latest()->get()->groupBy('subject_id');
        return response()->json([
            'as_investor' => $asInvestor->map(fn ($c) => $this->presentConnection($c, $events->get($c->id))),
            'incoming' => $incoming->map(fn ($c) => $this->presentConnection($c, $events->get($c->id))),
        ]);
    }

    public function respondConnection(Request $request, InvestorConnection $connection, ActingContext $contexts): JsonResponse
    {
        $user = $request->user();
        $project = $connection->project;
        abort_unless($project->isMember($user), 403, 'Only founding-team members can respond to connection requests.');
        abort_unless($connection->status === 'pending', 422, 'Only pending connection requests can be answered.');
        $data = $request->validate(['decision' => 'required|in:accepted,declined']);
        $from = $connection->status;
        $connection->update(['status' => $data['decision'], 'responded_by_user_id' => $user->id, 'responded_at' => now()]);
        $this->event('investor_connection', $connection->id, $user, $from, $data['decision']);
        $this->audit($request, $contexts, 'investor_connection.'.$data['decision'], $connection);
        $this->notify($connection->investor_user_id, 'connection_'.$data['decision'],
            'Connection request '.$data['decision'],
            $project->name.' '.$data['decision'].' the connection request.', 'investor_connection', $connection->id);
        return response()->json(['connection' => $this->presentConnection($connection->fresh())]);
    }

    public function proposeCommitment(Request $request, InvestorConnection $connection, ActingContext $contexts): JsonResponse
    {
        $user = $request->user();
        $project = $connection->project;
        abort_unless($connection->status === 'accepted', 422, 'Commitments require an accepted connection.');
        abort_unless($connection->investor_user_id === $user->id || $project->isMember($user),
            403, 'Only the connected investor or founding team can propose commitment terms.');
        abort_if($project->isMember($user) && $connection->investor_user_id === $user->id,
            422, 'Investors cannot commit to their own project.');
        $data = $request->validate([
            'amount' => 'required|numeric|min:0.01',
            'currency' => 'required|string|size:3',
            'type' => 'required|in:equity,convertible,grant,revenue_share',
            'note' => 'nullable|string|max:1000',
        ]);
        $commitment = InvestmentCommitment::create([
            'investor_connection_id' => $connection->id, 'project_id' => $project->id,
            'investor_user_id' => $connection->investor_user_id, 'proposed_by_user_id' => $user->id,
            'amount' => $data['amount'], 'currency' => strtoupper($data['currency']),
            'type' => $data['type'], 'note' => $data['note'] ?? null, 'status' => 'proposed',
        ]);
        $this->event('investment_commitment', $commitment->id, $user, null, 'proposed');
        $this->audit($request, $contexts, 'investment_commitment.proposed', $commitment);
        $recipients = $connection->investor_user_id === $user->id
            ? $project->members()->where('status', 'active')->pluck('user_id')
            : collect([$connection->investor_user_id]);
        foreach ($recipients as $recipientId) {
            $this->notify($recipientId, 'commitment_proposed', 'Investment commitment proposed',
                'Terms were proposed for '.$project->name.'. Both sides must confirm; no money moves in Brewrise.',
                'investment_commitment', $commitment->id);
        }
        return response()->json(['commitment' => $commitment], 201);
    }

    public function confirmCommitment(Request $request, InvestmentCommitment $commitment, ActingContext $contexts): JsonResponse
    {
        $user = $request->user();
        $project = $commitment->project;
        abort_unless(in_array($commitment->status, ['proposed', 'partially_confirmed'], true),
            422, 'Only open commitments can be confirmed.');
        $isInvestor = $commitment->investor_user_id === $user->id;
        $isFounder = $project->isMember($user);
        abort_unless($isInvestor || $isFounder, 403, 'Only the investor or founding team can confirm this commitment.');
        abort_if($isInvestor && $isFounder, 422, 'Investors cannot confirm a commitment to their own project.');
        if ($isInvestor) {
            abort_if($commitment->investor_confirmed_at, 422, 'The investor side has already confirmed.');
            $commitment->investor_confirmed_at = now();
        } else {
            abort_if($commitment->founder_confirmed_at, 422, 'The founding-team side has already confirmed.');
            $commitment->founder_confirmed_at = now();
            $commitment->founder_confirmed_by_user_id = $user->id;
        }
        $both = $commitment->investor_confirmed_at && $commitment->founder_confirmed_at;
        $from = $commitment->status;
        $commitment->status = $both ? 'confirmed' : 'partially_confirmed';
        if ($both) {
            $commitment->confirmed_at = now();
            $project->update(['stage' => 'funded', 'pitch_status' => 'funded']);
            app(BadgeAwarder::class)->backfill();
        }
        $commitment->save();
        $this->event('investment_commitment', $commitment->id, $user, $from, $commitment->status);
        $this->audit($request, $contexts, 'investment_commitment.'.$commitment->status, $commitment);
        $recipients = $isInvestor
            ? $project->members()->where('status', 'active')->pluck('user_id')
            : collect([$commitment->investor_user_id]);
        foreach ($recipients as $recipientId) {
            $this->notify($recipientId, 'commitment_'.$commitment->status,
                $both ? 'Investment commitment confirmed' : 'Commitment confirmed by one side',
                $both
                    ? 'Both sides confirmed the commitment for '.$project->name.'. Brewrise records the commitment and holds no money.'
                    : 'One side confirmed the commitment for '.$project->name.'. The other side still needs to confirm.',
                'investment_commitment', $commitment->id);
        }
        return response()->json(['commitment' => $commitment->fresh()]);
    }

    public function declineCommitment(Request $request, InvestmentCommitment $commitment, ActingContext $contexts): JsonResponse
    {
        $user = $request->user();
        abort_unless(in_array($commitment->status, ['proposed', 'partially_confirmed'], true),
            422, 'Only open commitments can be declined.');
        abort_unless($commitment->investor_user_id === $user->id || $commitment->project->isMember($user),
            403, 'Only the investor or founding team can decline this commitment.');
        $from = $commitment->status;
        $commitment->update(['status' => 'declined']);
        $this->event('investment_commitment', $commitment->id, $user, $from, 'declined');
        $this->audit($request, $contexts, 'investment_commitment.declined', $commitment);
        return response()->json(['commitment' => $commitment->fresh()]);
    }

    /** Confirmed commitments form the investor portfolio; amount never affects reputation. */
    public function portfolio(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->verifiedInvestor($user), 403, 'A verified investor account is required.');
        $commitments = InvestmentCommitment::where('investor_user_id', $user->id)
            ->with('project.organization:id,name,slug')->latest()->get();
        return response()->json([
            'portfolio' => $commitments->where('status', 'confirmed')->values(),
            'pipeline' => $commitments->where('status', '!=', 'confirmed')->values(),
        ]);
    }

    public function notifications(Request $request): JsonResponse
    {
        return response()->json(['notifications' => UserNotification::where('user_id', $request->user()->id)
            ->latest()->limit(50)->get()]);
    }

    private function verifiedInvestor(User $u): bool
    {
        return $u->roleProfiles()->where('role', 'investor')->where('status', 'active')
            ->where('verification_status', 'verified')->exists();
    }

    private function presentConnection(InvestorConnection $c, $events = null): array
    {
        $c->loadMissing('project.organization:id,name,slug', 'investor:id,name,email', 'commitments');
        $data = $c->toArray();
        $data['events'] = $events ?? ConnectionEvent::where('subject_type', 'investor_connection')
            ->where('subject_id', $c->id)->latest()->get();
        return $data;
    }

    private function event(string $type, int $id, User $actor, ?string $from, string $to): void
    {
        ConnectionEvent::create(['subject_type' => $type, 'subject_id' => $id,
            'actor_user_id' => $actor->id, 'from_status' => $from, 'to_status' => $to]);
    }

    private function audit(Request $request, ActingContext $contexts, string $action, $subject): void
    {
        AuditLog::record($request->user(), $contexts->current($request), $action,
            $subject::class, $subject->id, ['status' => $subject->status]);
    }

    private function notify(int $userId, string $type, string $title, string $body, string $subjectType, int $subjectId): void
    {
        UserNotification::create(['user_id' => $userId, 'type' => $type, 'title' => $title,
            'body' => $body, 'subject_type' => $subjectType, 'subject_id' => $subjectId]);
    }
}
