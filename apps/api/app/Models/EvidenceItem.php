<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class EvidenceItem extends Model
{
    protected $fillable = ['organization_id','user_id','subject_type','subject_id','kind','title','trust_label','status','confirmed_by_user_id','occurred_at','metadata'];
    protected function casts(): array { return ['occurred_at' => 'datetime', 'metadata' => 'array']; }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
