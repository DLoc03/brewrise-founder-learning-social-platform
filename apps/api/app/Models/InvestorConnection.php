<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\{BelongsTo,HasMany};
class InvestorConnection extends Model {
    protected $fillable = ['project_id','investor_user_id','status','message','responded_by_user_id','responded_at'];
    protected function casts(): array { return ['responded_at'=>'datetime']; }
    public function project(): BelongsTo { return $this->belongsTo(Project::class); }
    public function investor(): BelongsTo { return $this->belongsTo(User::class,'investor_user_id'); }
    public function commitments(): HasMany { return $this->hasMany(InvestmentCommitment::class)->latest(); }
}
