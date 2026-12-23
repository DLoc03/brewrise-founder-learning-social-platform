<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\{BelongsTo,HasMany};
class Project extends Model {
    protected $fillable = ['organization_id','name','slug','summary','problem','target_customer','solution','business_model','funding_ask','visibility','stage','pitch_status','brewbase_workspace_url'];
    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function members(): HasMany { return $this->hasMany(ProjectMember::class); }
    public function mentors(): HasMany { return $this->hasMany(ProjectMentor::class); }
    public function feedback(): HasMany { return $this->hasMany(ProjectFeedback::class)->latest(); }
    public function evidence(): HasMany { return $this->hasMany(EvidenceItem::class)->latest(); }
    public function gateEvaluations(): HasMany { return $this->hasMany(GateEvaluation::class)->latest('evaluated_at'); }
    public function investorConnections(): HasMany { return $this->hasMany(InvestorConnection::class)->latest(); }
    public function investmentCommitments(): HasMany { return $this->hasMany(InvestmentCommitment::class)->latest(); }
    public function isMember(User $u): bool { return $this->members()->where('user_id',$u->id)->where('status','active')->exists(); }
    public function isActiveMentor(User $u): bool { return $this->mentors()->where('mentor_user_id',$u->id)->where('status','active')->exists(); }
}
