<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class CohortInstructor extends Model
{
    protected $fillable = ['organization_id','cohort_id','user_id'];
    public function cohort(): BelongsTo { return $this->belongsTo(Cohort::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
