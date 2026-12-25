<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Per-cohort deadline override for an assignment (two-layer deadline). */
class CohortAssignmentDeadline extends Model
{
    protected $fillable = ['organization_id', 'cohort_id', 'assignment_id', 'due_at'];

    protected function casts(): array { return ['due_at' => 'datetime']; }

    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function cohort(): BelongsTo { return $this->belongsTo(Cohort::class); }
    public function assignment(): BelongsTo { return $this->belongsTo(Assignment::class); }
}
