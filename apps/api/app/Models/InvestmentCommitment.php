<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class InvestmentCommitment extends Model {
    protected $fillable = ['investor_connection_id','project_id','investor_user_id','proposed_by_user_id',
        'amount','currency','type','note','status','investor_confirmed_at','founder_confirmed_at',
        'founder_confirmed_by_user_id','confirmed_at'];
    protected function casts(): array { return ['amount'=>'decimal:2','investor_confirmed_at'=>'datetime',
        'founder_confirmed_at'=>'datetime','confirmed_at'=>'datetime']; }
    public function connection(): BelongsTo { return $this->belongsTo(InvestorConnection::class,'investor_connection_id'); }
    public function project(): BelongsTo { return $this->belongsTo(Project::class); }
    public function investor(): BelongsTo { return $this->belongsTo(User::class,'investor_user_id'); }
    public function proposedBy(): BelongsTo { return $this->belongsTo(User::class,'proposed_by_user_id'); }
}
