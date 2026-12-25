<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

class Assignment extends Model
{
    use SoftDeletes;

    public const STATUSES = ['draft', 'published', 'archived'];
    public const LATE_POLICIES = ['allow_late', 'lock_after_due'];

    protected $fillable = [
        'organization_id', 'path_module_id', 'lesson_id', 'title', 'instructions',
        'sort_order', 'required', 'status', 'due_at', 'late_policy', 'max_attempts',
        'created_by', 'published_at', 'archived_at',
    ];

    protected $attributes = [
        'status' => 'published',
        'late_policy' => 'allow_late',
        'required' => true,
    ];

    protected function casts(): array
    {
        return [
            'required' => 'boolean',
            'due_at' => 'datetime',
            'max_attempts' => 'integer',
            'published_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function module(): BelongsTo { return $this->belongsTo(PathModule::class, 'path_module_id'); }
    public function submissions(): HasMany { return $this->hasMany(Submission::class); }
    public function cohortDeadlines(): HasMany { return $this->hasMany(CohortAssignmentDeadline::class); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by'); }

    /**
     * Two-layer deadline: a per-cohort override wins over the assignment
     * default; null means no deadline applies.
     */
    public function appliedDueAtForCohort(?int $cohortId): ?Carbon
    {
        if ($cohortId) {
            $override = $this->relationLoaded('cohortDeadlines')
                ? $this->cohortDeadlines->firstWhere('cohort_id', $cohortId)
                : $this->cohortDeadlines()->where('cohort_id', $cohortId)->first();
            if ($override) {
                return $override->due_at;
            }
        }

        return $this->due_at;
    }

    /**
     * Extra attempts granted to one enrollment. There is no grant column:
     * every instructor review that requests a revision grants that learner
     * exactly one more attempt (recorded in the audit log at review time),
     * so the grant count is the number of revision_requested reviews on
     * the enrollment's submissions for this assignment. This keeps a
     * learner who used up max_attempts from being stuck when the
     * instructor asks for another revision.
     */
    public function revisionGrantsFor(int $enrollmentId): int
    {
        return InstructorReview::query()
            ->where('decision', 'revision_requested')
            ->whereHas('submission', fn ($q) => $q
                ->where('enrollment_id', $enrollmentId)
                ->where('assignment_id', $this->id))
            ->count();
    }

    /** Allowed attempts for an enrollment; null means unlimited. */
    public function allowedAttemptsFor(int $enrollmentId): ?int
    {
        if ($this->max_attempts === null) {
            return null;
        }

        return $this->max_attempts + $this->revisionGrantsFor($enrollmentId);
    }

    public function attemptsUsedFor(int $enrollmentId): int
    {
        return $this->submissions()->where('enrollment_id', $enrollmentId)->count();
    }

    /** Attempts left for an enrollment; null means unlimited. */
    public function attemptsLeftFor(int $enrollmentId): ?int
    {
        $allowed = $this->allowedAttemptsFor($enrollmentId);

        return $allowed === null ? null : max(0, $allowed - $this->attemptsUsedFor($enrollmentId));
    }
}
