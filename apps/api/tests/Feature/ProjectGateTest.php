<?php
use App\Models\{EvidenceItem,Organization,Project,User};
use App\Services\FounderReadyGate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
uses(RefreshDatabase::class);
beforeEach(fn() => $this->withHeaders(['Origin'=>'http://localhost:3003','Referer'=>'http://localhost:3003/en']));

function gateUser(string $name,string $email,?string $role=null,string $verification='verified'): User {
    $u = User::create(['name'=>$name,'email'=>$email,'password'=>Hash::make('password'),'locale'=>'en','status'=>'active']);
    $u->profile()->create([]);
    if ($role) $u->roleProfiles()->create(['role'=>$role,'status'=>'active','verification_status'=>$verification]);
    return $u;
}
function gateWorld(array $overrides=[]): array {
    $org = Organization::create(['name'=>'Anchor','slug'=>'anchor-'.uniqid(),'status'=>'approved']);
    $founder = gateUser('Founder','founder-'.uniqid().'@brewrise.test','learner');
    $mentor = gateUser('Mentor','mentor-'.uniqid().'@brewrise.test','mentor');
    $project = Project::create(array_merge([
        'organization_id'=>$org->id,'name'=>'Cafe Queue','slug'=>'cafe-queue-'.uniqid(),
        'problem'=>'Queues','target_customer'=>'Coffee shops','solution'=>'Pre-order',
        'business_model'=>'Subscription','funding_ask'=>'USD 10,000','visibility'=>'public',
    ],$overrides));
    $project->members()->create(['user_id'=>$founder->id,'role'=>'founder','status'=>'active']);
    $project->mentors()->create(['mentor_user_id'=>$mentor->id,'status'=>'active']);
    return compact('org','founder','mentor','project');
}
function satisfyGate(array $w, ?string $except=null): void {
    if ($except!=='learning') EvidenceItem::create(['organization_id'=>$w['org']->id,'user_id'=>$w['founder']->id,
        'subject_type'=>'learning_path','subject_id'=>1,'kind'=>'learning_path_completed','title'=>'Path completed',
        'trust_label'=>'system_recorded','status'=>'recorded','occurred_at'=>now()]);
    if ($except!=='evidence') $w['project']->evidence()->create(['organization_id'=>$w['org']->id,
        'user_id'=>$w['founder']->id,'subject_type'=>'project','subject_id'=>$w['project']->id,
        'kind'=>'problem_evidence','title'=>'Interviews','trust_label'=>'confirmed_by_related_party',
        'status'=>'recorded','confirmed_by_user_id'=>$w['mentor']->id,'occurred_at'=>now()]);
    if ($except!=='mentor') $w['project']->feedback()->create(['author_user_id'=>$w['mentor']->id,
        'author_role'=>'mentor','kind'=>'pitch_ready','body'=>'Ready.','status'=>'open']);
}

it('keeps the gate closed when any single condition is missing', function () {
    foreach (['learning','evidence','mentor'] as $missing) {
        $w = gateWorld(); satisfyGate($w,$missing);
        $result = app(FounderReadyGate::class)->evaluate($w['project']);
        expect($result['passed'])->toBeFalse()
            ->and($w['project']->fresh()->stage)->toBe('building')
            ->and($result['next_missing']['passed'])->toBeFalse();
    }
    $w = gateWorld(['funding_ask'=>null]); satisfyGate($w);
    $result = app(FounderReadyGate::class)->evaluate($w['project']);
    expect($result['passed'])->toBeFalse()
        ->and(collect($result['criteria'])->firstWhere('key','project_profile_complete')['missing_fields'])
        ->toContain('funding_ask');
});

it('opens the gate and records evaluation history when all five conditions pass', function () {
    $w = gateWorld(); satisfyGate($w);
    $result = app(FounderReadyGate::class)->evaluate($w['project'],$w['founder']);
    expect($result['passed'])->toBeTrue()
        ->and($w['project']->fresh()->stage)->toBe('founder_ready')
        ->and($w['project']->fresh()->pitch_status)->toBe('pitching')
        ->and($w['project']->gateEvaluations()->where('result','passed')->count())->toBe(1);
    $this->getJson("/api/projects/{$w['project']->id}")->assertOk()
        ->assertJsonPath('project.gate.passed',true);
});

it('blocks the gate while a mandatory revision is open and self-declared evidence does not count', function () {
    $w = gateWorld(); satisfyGate($w,'evidence');
    $w['project']->evidence()->create(['organization_id'=>$w['org']->id,'user_id'=>$w['founder']->id,
        'subject_type'=>'project','subject_id'=>$w['project']->id,'kind'=>'problem_evidence',
        'title'=>'Self declared interviews','trust_label'=>'self_declared','status'=>'recorded','occurred_at'=>now()]);
    $result = app(FounderReadyGate::class)->evaluate($w['project']);
    expect(collect($result['criteria'])->firstWhere('key','problem_evidence_confirmed')['passed'])->toBeFalse();

    $w2 = gateWorld(); satisfyGate($w2);
    $this->actingAs($w2['mentor'])->postJson("/api/projects/{$w2['project']->id}/feedback",
        ['kind'=>'revision_required','body'=>'Fix the funding ask.'])->assertCreated()
        ->assertJsonPath('gate.passed',false);
    expect($w2['project']->fresh()->stage)->toBe('building');
    $feedbackId = $w2['project']->feedback()->where('kind','revision_required')->value('id');
    $this->actingAs($w2['founder'])->postJson("/api/projects/{$w2['project']->id}/feedback/{$feedbackId}/resolve")
        ->assertOk()->assertJsonPath('gate.passed',true);
});

it('enforces project scope for outsiders, unrelated mentors, and guests', function () {
    $w = gateWorld();
    $outsider = gateUser('Outsider','outsider-'.uniqid().'@brewrise.test','learner');
    $otherMentor = gateUser('Other Mentor','other-'.uniqid().'@brewrise.test','mentor');
    $this->getJson('/api/projects')->assertUnauthorized();
    $this->actingAs($outsider)->patchJson("/api/projects/{$w['project']->id}",['name'=>'Hijack'])->assertForbidden();
    $this->actingAs($outsider)->getJson("/api/projects/{$w['project']->id}")->assertForbidden();
    $this->actingAs($otherMentor)->postJson("/api/projects/{$w['project']->id}/feedback",
        ['kind'=>'pitch_ready','body'=>'Ready.'])->assertForbidden();
    $this->actingAs($w['founder'])->getJson('/api/projects')->assertOk()
        ->assertJsonPath('mine.0.id',$w['project']->id);
    $this->actingAs($w['mentor'])->getJson('/api/projects')->assertOk()
        ->assertJsonPath('invited_to_mentor.0.id',$w['project']->id);
});
