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

    /** A2 submission configuration. Instructors may narrow these, never widen past the system whitelist/cap. */
    public const SUBMISSION_MODES = ['text', 'file', 'url'];
    public const SYSTEM_FILE_TYPES = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
        'txt', 'md', 'csv', 'png', 'jpg', 'jpeg', 'webp', 'zip',
    ];
    public const DEFAULT_MAX_FILE_SIZE_MB = 10;
    public const SYSTEM_MAX_FILE_SIZE_MB = 25;
    public const DEFAULT_MAX_FILES = 5;

    protected $fillable = [
        'organization_id', 'path_module_id', 'lesson_id', 'title', 'instructions',
        'sort_order', 'required', 'status', 'due_at', 'late_policy', 'max_attempts',
        'submission_modes', 'allowed_file_types', 'max_file_size_mb', 'max_files',
        'created_by', 'published_at', 'archived_at',
    ];

    protected $attributes = [
        'status' => 'published',
        'late_policy' => 'allow_late',
        'required' => true,
        'submission_modes' => '["text","file","url"]',
        'allowed_file_types' => '["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","md","csv","png","jpg","jpeg","webp","zip"]',
        'max_file_size_mb' => self::DEFAULT_MAX_FILE_SIZE_MB,
        'max_files' => self::DEFAULT_MAX_FILES,
    ];

    protected function casts(): array
    {
        return [
            'required' => 'boolean',
            'due_at' => 'datetime',
            'max_attempts' => 'integer',
            'published_at' => 'datetime',
            'archived_at' => 'datetime',
            'submission_modes' => 'array',
            'allowed_file_types' => 'array',
            'max_file_size_mb' => 'integer',
            'max_files' => 'integer',
        ];
    }

    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function module(): BelongsTo { return $this->belongsTo(PathModule::class, 'path_module_id'); }
    public function submissions(): HasMany { return $this->hasMany(Submission::class); }
    public function cohortDeadlines(): HasMany { return $this->hasMany(CohortAssignmentDeadline::class); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by'); }
    public function submissionDrafts(): HasMany { return $this->hasMany(SubmissionDraft::class); }

    /** Configured modes, falling back to all modes for legacy/null rows and dropping unknown values. */
    public function submissionModeList(): array
    {
        $modes = array_values(array_intersect(self::SUBMISSION_MODES, (array) ($this->submission_modes ?? [])));

        return $modes !== [] ? $modes : self::SUBMISSION_MODES;
    }

    /** Configured file types, always intersected with the system whitelist. */
    public function allowedFileTypeList(): array
    {
        $types = array_values(array_intersect(self::SYSTEM_FILE_TYPES, array_map(
            fn ($type) => strtolower((string) $type),
            (array) ($this->allowed_file_types ?? [])
        )));

        return $types !== [] ? $types : self::SYSTEM_FILE_TYPES;
    }

    /** Per-file size cap in MB: instructor setting clamped to the system cap. */
    public function effectiveMaxFileSizeMb(): int
    {
        $configured = (int) ($this->max_file_size_mb ?? self::DEFAULT_MAX_FILE_SIZE_MB);

        return max(1, min($configured > 0 ? $configured : self::DEFAULT_MAX_FILE_SIZE_MB, self::SYSTEM_MAX_FILE_SIZE_MB));
    }

    public function fileCountCap(): int
    {
        $configured = (int) ($this->max_files ?? self::DEFAULT_MAX_FILES);

        return $configured > 0 ? $configured : self::DEFAULT_MAX_FILES;
    }

    /** Normalized A2 config for API payloads (defaults filled, effective cap exposed). */
    public function submissionConfig(): array
    {
        return [
            'submission_modes' => $this->submissionModeList(),
            'allowed_file_types' => $this->allowedFileTypeList(),
            'max_file_size_mb' => (int) ($this->max_file_size_mb ?? self::DEFAULT_MAX_FILE_SIZE_MB),
            'effective_max_file_size_mb' => $this->effectiveMaxFileSizeMb(),
            'max_files' => $this->fileCountCap(),
        ];
    }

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
