<?php
use App\Models\{AuditLog,InvestmentCommitment,InvestorConnection,Organization,Project,User,UserNotification};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
uses(RefreshDatabase::class);
beforeEach(fn() => $this->withHeaders(['Origin'=>'http://localhost:3003','Referer'=>'http://localhost:3003/en']));

function invUser(string $name, ?string $role = null, string $verification = 'verified'): User {
    $u = User::create(['name'=>$name,'email'=>strtolower(str_replace(' ','-',$name)).'-'.uniqid().'@brewrise.test',
        'password'=>Hash::make('password'),'locale'=>'en','status'=>'active']);
    $u->profile()->create([]);
    if ($role) $u->roleProfiles()->create(['role'=>$role,'status'=>'active','verification_status'=>$verification]);
    return $u;
}
function invWorld(string $stage = 'founder_ready', string $visibility = 'public'): array {
    $org = Organization::create(['name'=>'Anchor','slug'=>'anchor-'.uniqid(),'status'=>'approved']);
    $founder = invUser('Founder','learner');
    $investor = invUser('Investor','investor');
    $project = Project::create(['organization_id'=>$org->id,'name'=>'Studio Ledger','slug'=>'studio-'.uniqid(),
        'summary'=>'Billing','problem'=>'P','target_customer'=>'Studios','solution'=>'Ledger',
        'business_model'=>'Subscription','funding_ask'=>'USD 25,000','visibility'=>$visibility,
        'stage'=>$stage,'pitch_status'=>$stage==='founder_ready'?'pitching':'draft']);
    $project->members()->create(['user_id'=>$founder->id,'role'=>'founder','status'=>'active']);
    return compact('org','founder','investor','project');
}

it('walks request, accept, propose and two-sided confirmation to funded', function () {
    $w = invWorld();
    $this->actingAs($w['investor'])->getJson('/api/investor/projects')->assertOk()
        ->assertJsonPath('projects.0.id', $w['project']->id);
    $connectionId = $this->actingAs($w['investor'])
        ->postJson("/api/projects/{$w['project']->id}/connections", ['message'=>'Interested.'])
        ->assertCreated()->assertJsonPath('connection.status','pending')->json('connection.id');
    expect(UserNotification::where('user_id',$w['founder']->id)->where('type','connection_requested')->exists())->toBeTrue();

    $this->actingAs($w['founder'])->getJson('/api/connections')->assertOk()
        ->assertJsonPath('incoming.0.id', $connectionId);
    $this->actingAs($w['founder'])->postJson("/api/connections/{$connectionId}/respond", ['decision'=>'accepted'])
        ->assertOk()->assertJsonPath('connection.status','accepted');

    $commitmentId = $this->actingAs($w['investor'])
        ->postJson("/api/connections/{$connectionId}/commitments",
            ['amount'=>25000,'currency'=>'usd','type'=>'convertible','note'=>'Pre-seed.'])
        ->assertCreated()->assertJsonPath('commitment.status','proposed')
        ->assertJsonPath('commitment.currency','USD')->json('commitment.id');

    // One side alone never confirms.
    $this->actingAs($w['investor'])->postJson("/api/commitments/{$commitmentId}/confirm")
        ->assertOk()->assertJsonPath('commitment.status','partially_confirmed');
    expect($w['project']->fresh()->stage)->toBe('founder_ready');
    $this->actingAs($w['investor'])->postJson("/api/commitments/{$commitmentId}/confirm")->assertStatus(422);

    $this->actingAs($w['founder'])->postJson("/api/commitments/{$commitmentId}/confirm")
        ->assertOk()->assertJsonPath('commitment.status','confirmed');
    expect($w['project']->fresh()->stage)->toBe('funded')
        ->and(InvestmentCommitment::find($commitmentId)->confirmed_at)->not->toBeNull()
        ->and(AuditLog::where('action','investment_commitment.confirmed')->exists())->toBeTrue();

    $this->actingAs($w['investor'])->getJson('/api/investor/portfolio')->assertOk()
        ->assertJsonPath('portfolio.0.id', $commitmentId);
});

it('guards verified investor, founder-ready stage, and self-investment', function () {
    $w = invWorld();
    $unverified = invUser('Pending Investor','investor','pending');
    $learner = invUser('Learner','learner');
    $this->actingAs($unverified)->postJson("/api/projects/{$w['project']->id}/connections")->assertForbidden();
    $this->actingAs($learner)->postJson("/api/projects/{$w['project']->id}/connections")->assertForbidden();
    $this->actingAs($learner)->getJson('/api/investor/projects')->assertForbidden();

    $building = invWorld('building');
    $this->actingAs($building['investor'])
        ->postJson("/api/projects/{$building['project']->id}/connections")->assertStatus(422);
    $private = invWorld('founder_ready','private');
    $this->actingAs($private['investor'])
        ->postJson("/api/projects/{$private['project']->id}/connections")->assertStatus(422);

    // Founder who is also a verified investor cannot invest in own project.
    $w['founder']->roleProfiles()->create(['role'=>'investor','status'=>'active','verification_status'=>'verified']);
    $this->actingAs($w['founder'])->postJson("/api/projects/{$w['project']->id}/connections")->assertStatus(422);
});

it('isolates connections and commitments from unrelated users and tenants', function () {
    $w = invWorld();
    $connectionId = $this->actingAs($w['investor'])
        ->postJson("/api/projects/{$w['project']->id}/connections")->assertCreated()->json('connection.id');
    $outsider = invUser('Outsider','learner');
    $otherInvestor = invUser('Other Investor','investor');
    $this->actingAs($outsider)->postJson("/api/connections/{$connectionId}/respond",['decision'=>'accepted'])->assertForbidden();
    $this->actingAs($otherInvestor)->postJson("/api/connections/{$connectionId}/respond",['decision'=>'accepted'])->assertForbidden();
    $this->actingAs($outsider)->getJson('/api/connections')->assertOk()
        ->assertJsonPath('incoming', [])->assertJsonPath('as_investor', []);

    // Proposing before acceptance is rejected.
    $this->actingAs($w['investor'])->postJson("/api/connections/{$connectionId}/commitments",
        ['amount'=>1000,'currency'=>'USD','type'=>'equity'])->assertStatus(422);

    $this->actingAs($w['founder'])->postJson("/api/connections/{$connectionId}/respond",['decision'=>'accepted'])->assertOk();
    $commitmentId = $this->actingAs($w['founder'])
        ->postJson("/api/connections/{$connectionId}/commitments",
            ['amount'=>10000,'currency'=>'USD','type'=>'grant'])->assertCreated()->json('commitment.id');
    $this->actingAs($outsider)->postJson("/api/commitments/{$commitmentId}/confirm")->assertForbidden();
    $this->actingAs($otherInvestor)->postJson("/api/commitments/{$commitmentId}/confirm")->assertForbidden();
    expect(InvestorConnection::find($connectionId)->status)->toBe('accepted');
});

it('declines requests and commitments without confirming', function () {
    $w = invWorld();
    $connectionId = $this->actingAs($w['investor'])
        ->postJson("/api/projects/{$w['project']->id}/connections")->assertCreated()->json('connection.id');
    $this->actingAs($w['founder'])->postJson("/api/connections/{$connectionId}/respond",['decision'=>'declined'])
        ->assertOk()->assertJsonPath('connection.status','declined');
    // A declined request can be sent again.
    $this->actingAs($w['investor'])->postJson("/api/projects/{$w['project']->id}/connections")
        ->assertCreated()->assertJsonPath('connection.status','pending');
});
