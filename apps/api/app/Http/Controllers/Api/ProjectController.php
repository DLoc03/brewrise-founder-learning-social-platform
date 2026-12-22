<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{EvidenceItem,Project,ProjectFeedback,ProjectMentor,User};
use App\Services\{ActingContext,FounderReadyGate};
use Illuminate\Http\{JsonResponse,Request};
use Illuminate\Support\Str;
class ProjectController extends Controller {
    public function index(Request $request): JsonResponse {
        $user = $request->user();
        $mine = Project::whereHas('members',fn($q)=>$q->where('user_id',$user->id)->where('status','active'))
            ->with('organization:id,name,slug')->latest()->get();
        $invited = Project::whereHas('mentors',fn($q)=>$q->where('mentor_user_id',$user->id)
            ->whereIn('status',['invited','active']))->with('organization:id,name,slug')->latest()->get();
        return response()->json([
            'mine'=>$mine,
            'pitching'=>$mine->where('stage','founder_ready')->values(),
            'invited_to_mentor'=>$invited,
            'public_founder_ready'=>Project::where('visibility','public')->where('stage','founder_ready')
                ->with('organization:id,name,slug')->latest()->get(),
        ]);
    }
    public function store(Request $request, FounderReadyGate $gate): JsonResponse {
        $data = $request->validate($this->rules(true));
        if (!empty($data['organization_id'])) {
            abort_unless($request->user()->organizationMemberships()
                ->where('organization_id',$data['organization_id'])->where('status','active')->exists(),
                403,'The organization scope is not available.');
        }
        $data['slug'] = Str::slug($data['name']).'-'.Str::lower(Str::random(6));
        $project = Project::create($data);
        $project->members()->create(['user_id'=>$request->user()->id,'role'=>'founder','status'=>'active']);
        $result = $gate->evaluate($project,$request->user());
        return response()->json(['project'=>$this->present($project->fresh()),'gate'=>$this->gatePayload($result)],201);
    }
    public function show(Request $request, Project $project, ActingContext $contexts): JsonResponse {
        $user = $request->user();
        $publicPitch = $project->visibility==='public' && $project->stage==='founder_ready';
        if (!$publicPitch) {
            abort_unless($user,401);
            $context = $contexts->current($request);
            $allowed = $project->isMember($user) || $project->isActiveMentor($user)
                || (($context['type']??null)==='platform' && $user->isPlatformAdmin());
            abort_unless($allowed,403,'The project scope is not available.');
        }
        return response()->json(['project'=>$this->present($project,true)]);
    }
    public function update(Request $request, Project $project, FounderReadyGate $gate): JsonResponse {
        abort_unless($project->isMember($request->user()),403,'Only founding-team members can edit the project.');
        $project->update($request->validate($this->rules(false)));
        $result = $gate->evaluate($project->fresh(),$request->user());
        return response()->json(['project'=>$this->present($project->fresh(),true),'gate'=>$this->gatePayload($result)]);
    }
    public function addEvidence(Request $request, Project $project, FounderReadyGate $gate): JsonResponse {
        abort_unless($project->isMember($request->user()),403,'Only founding-team members can add evidence.');
        $data = $request->validate(['kind'=>'required|string|max:80','title'=>'required|string|max:255',
            'description'=>'nullable|string','url'=>'nullable|url|max:2048']);
        $evidence = $project->evidence()->create([
            'organization_id'=>$project->organization_id,'user_id'=>$request->user()->id,
            'subject_type'=>'project','subject_id'=>$project->id,'kind'=>$data['kind'],
            'title'=>$data['title'],'description'=>$data['description']??null,
            'trust_label'=>'self_declared','status'=>'recorded','occurred_at'=>now(),
            'metadata'=>['url'=>$data['url']??null],
        ]);
        $result = $gate->evaluate($project,$request->user());
        return response()->json(['evidence'=>$evidence,'gate'=>$this->gatePayload($result)],201);
    }
    public function confirmEvidence(Request $request, Project $project, EvidenceItem $evidence, FounderReadyGate $gate): JsonResponse {
        abort_unless($evidence->project_id===$project->id,404);
        $user = $request->user();
        $isMentor = $project->isActiveMentor($user) && $this->verifiedMentor($user);
        $isInstructor = $project->organization_id && $user->organizationMemberships()
            ->where('organization_id',$project->organization_id)
            ->where('membership_role','instructor')->where('status','active')->exists();
        abort_unless($isMentor || $isInstructor,403,'Evidence confirmation scope is not available.');
        abort_if($evidence->user_id===$user->id,403,'Evidence cannot be self-confirmed.');
        $evidence->update(['trust_label'=>'confirmed_by_related_party','confirmed_by_user_id'=>$user->id]);
        $result = $gate->evaluate($project,$user);
        return response()->json(['evidence'=>$evidence->fresh(),'gate'=>$this->gatePayload($result)]);
    }
    public function inviteMentor(Request $request, Project $project): JsonResponse {
        abort_unless($project->isMember($request->user()),403,'Only founding-team members can invite a mentor.');
        $data = $request->validate(['email'=>'required|email','scope'=>'nullable|string']);
        $mentor = User::where('email',$data['email'])->first();
        abort_unless($mentor && $this->verifiedMentor($mentor),422,'A verified mentor account is required.');
        $link = $project->mentors()->updateOrCreate(['mentor_user_id'=>$mentor->id],
            ['invited_by_user_id'=>$request->user()->id,'status'=>'invited','scope'=>$data['scope']??null]);
        return response()->json(['project_mentor'=>$link->load('mentor:id,name,email')],201);
    }
    public function acceptMentor(Request $request, Project $project): JsonResponse {
        $link = $project->mentors()->where('mentor_user_id',$request->user()->id)->first();
        abort_unless($link,403,'The mentor invitation is not available.');
        $link->update(['status'=>'active']);
        return response()->json(['project_mentor'=>$link->fresh()]);
    }
    public function addFeedback(Request $request, Project $project, FounderReadyGate $gate): JsonResponse {
        $user = $request->user();
        abort_unless($project->isActiveMentor($user) && $this->verifiedMentor($user),
            403,'Only the assigned verified mentor can give gate feedback.');
        $data = $request->validate(['kind'=>'required|in:comment,pitch_ready,revision_required','body'=>'required|string']);
        $feedback = $project->feedback()->create(['author_user_id'=>$user->id,'author_role'=>'mentor',
            'kind'=>$data['kind'],'body'=>$data['body'],'status'=>'open']);
        $result = $gate->evaluate($project,$user);
        return response()->json(['feedback'=>$feedback,'gate'=>$this->gatePayload($result)],201);
    }
    public function resolveFeedback(Request $request, Project $project, ProjectFeedback $feedback, FounderReadyGate $gate): JsonResponse {
        abort_unless($feedback->project_id===$project->id,404);
        abort_unless($project->isMember($request->user()) || $feedback->author_user_id===$request->user()->id,
            403,'Feedback resolution scope is not available.');
        $feedback->update(['status'=>'resolved','resolved_by_user_id'=>$request->user()->id,'resolved_at'=>now()]);
        $result = $gate->evaluate($project,$request->user());
        return response()->json(['feedback'=>$feedback->fresh(),'gate'=>$this->gatePayload($result)]);
    }
    public function evaluations(Request $request, Project $project): JsonResponse {
        abort_unless($project->isMember($request->user()) || $project->isActiveMentor($request->user()),
            403,'The project scope is not available.');
        return response()->json(['evaluations'=>$project->gateEvaluations()->limit(50)->get()]);
    }
    private function verifiedMentor(User $u): bool {
        return $u->roleProfiles()->where('role','mentor')->where('status','active')
            ->where('verification_status','verified')->exists();
    }
    private function rules(bool $creating): array {
        $req = $creating ? 'required' : 'sometimes';
        return ['organization_id'=>'nullable|integer|exists:organizations,id',
            'name'=>"$req|string|max:255",'summary'=>'nullable|string','problem'=>'nullable|string',
            'target_customer'=>'nullable|string','solution'=>'nullable|string','business_model'=>'nullable|string',
            'funding_ask'=>'nullable|string|max:255','visibility'=>'sometimes|in:private,public',
            'brewbase_workspace_url'=>'nullable|url|max:2048'];
    }
    private function gatePayload(array $r): array {
        return ['passed'=>$r['passed'],'criteria'=>$r['criteria'],'next_missing'=>$r['next_missing'],
            'evaluation_id'=>$r['evaluation']->id];
    }
    private function present(Project $p, bool $detail=false): array {
        $p->loadMissing('organization:id,name,slug','members.user:id,name,email','mentors.mentor:id,name,email');
        $data = $p->toArray();
        if ($detail) {
            $latest = $p->gateEvaluations()->first();
            $data['evidence'] = $p->evidence()->with('user:id,name','confirmedBy:id,name')->get()
                ->map(fn($e)=>[...$e->toArray(),'confirmed_by'=>$e->confirmedBy])->all();
            $data['feedback'] = $p->feedback()->with('author:id,name')->get();
            $data['gate'] = $latest ? ['passed'=>$latest->result==='passed','criteria'=>$latest->criteria_results,
                'next_missing'=>collect($latest->criteria_results)->firstWhere('passed',false),
                'evaluation_id'=>$latest->id,'evaluated_at'=>$latest->evaluated_at] : null;
            $data['gate_evaluations'] = $p->gateEvaluations()->limit(20)->get();
        }
        return $data;
    }
}
