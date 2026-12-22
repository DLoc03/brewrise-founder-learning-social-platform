<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class LearningPath extends Model
{
    protected $fillable = ['organization_id','title','slug','summary','goal','attainable_gate','status','visibility'];
    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function modules(): HasMany { return $this->hasMany(PathModule::class)->orderBy('sort_order'); }
    public function cohorts(): HasMany { return $this->hasMany(Cohort::class); }
}
