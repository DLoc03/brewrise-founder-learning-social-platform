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

    /** A3 grading: legacy pass/fail, or a fixed 100-point score scale. */
    public const GRADING_MODES = ['pass_fail', 'score'];
    public const MAX_SCORE = 100.0;
    public const DEFAULT_PASSING_SCORE = 50.0;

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
        'grading_mode', 'max_score', 'passing_score', 'rubric',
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
        // Legacy/new assignments default to pass/fail; the score mode is
        // opted into explicitly so existing behaviour never changes.
        'grading_mode' => 'pass_fail',
        'max_score' => self::MAX_SCORE,
        'passing_score' => self::DEFAULT_PASSING_SCORE,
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
            'max_score' => 'float',
            'passing_score' => 'float',
            'rubric' => 'array',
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

    /** Effective grading mode; legacy/null rows are pass/fail. */
    public function gradingMode(): string
    {
        return in_array($this->grading_mode, self::GRADING_MODES, true) ? $this->grading_mode : 'pass_fail';
    }

    public function passingScore(): float
    {
        $passing = $this->passing_score === null ? self::DEFAULT_PASSING_SCORE : (float) $this->passing_score;

        return max(0.0, min(self::MAX_SCORE, $passing));
    }

    /**
     * Normalized rubric criteria ([{id?, title, description, max_score}])
     * or null when no rubric is configured. Invalid stored rows are
     * dropped rather than trusted.
     */
    public function rubricCriteria(): ?array
    {
        return self::normalizeRubric($this->rubric);
    }

    /** Normalize raw rubric input; null/empty becomes null. */
    public static function normalizeRubric(mixed $rubric): ?array
    {
        if (! is_array($rubric) || $rubric === []) {
            return null;
        }
        $criteria = [];
        foreach ($rubric as $criterion) {
            if (! is_array($criterion)) {
                continue;
            }
            $title = trim((string) ($criterion['title'] ?? ''));
            $maxScore = $criterion['max_score'] ?? null;
            if ($title === '' || ! is_numeric($maxScore) || (float) $maxScore <= 0) {
                continue;
            }
            $row = [
                'title' => $title,
                'description' => isset($criterion['description']) && trim((string) $criterion['description']) !== ''
                    ? trim((string) $criterion['description']) : null,
                'max_score' => round((float) $maxScore, 2),
            ];
            if (isset($criterion['id']) && $criterion['id'] !== null && $criterion['id'] !== '') {
                $row = ['id' => $criterion['id']] + $row;
            }
            $criteria[] = $row;
        }

        return $criteria === [] ? null : $criteria;
    }

    /** A3 grading config for API payloads (defaults filled). */
    public function gradingConfig(): array
    {
        return [
            'grading_mode' => $this->gradingMode(),
            'max_score' => self::MAX_SCORE,
            'passing_score' => $this->passingScore(),
            'rubric' => $this->rubricCriteria(),
        ];
    }

    /** Normalized A2 config for API payloads (defaults filled, effective cap exposed). */
    public function submissionConfig(): array
    {
        return array_merge([
            'submission_modes' => $this->submissionModeList(),
            'allowed_file_types' => $this->allowedFileTypeList(),
            'max_file_size_mb' => (int) ($this->max_file_size_mb ?? self::DEFAULT_MAX_FILE_SIZE_MB),
            'effective_max_file_size_mb' => $this->effectiveMaxFileSizeMb(),
            'max_files' => $this->fileCountCap(),
        ], $this->gradingConfig());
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
     * a submission whose *effective* (latest) review requests a revision
     * grants that learner exactly one more attempt. Counting effective
     * reviews per submission (not every revision review) keeps regrades
     * from granting duplicates: regrading revision -> revision grants
     * nothing new, and regrading revision -> approved withdraws the
     * grant for that submission. This keeps a learner who used up
     * max_attempts from being stuck when the instructor asks for another
     * revision.
     */
    public function revisionGrantsFor(int $enrollmentId): int
    {
        return self::revisionGrantsByAssignment($enrollmentId, [$this->id])[$this->id] ?? 0;
    }

    /**
     * Effective revision grants keyed by enrollment id, for one
     * assignment (batch form of revisionGrantsFor).
     *
     * @param  iterable<int>  $enrollmentIds
     * @return array<int, int>
     */
    public static function revisionGrantsByEnrollment(int $assignmentId, iterable $enrollmentIds): array
    {
        $enrollmentIds = collect($enrollmentIds)->map(fn ($id) => (int) $id)->unique()->values();
        $grants = $enrollmentIds->mapWithKeys(fn (int $id) => [$id => 0])->all();
        if ($enrollmentIds->isEmpty()) {
            return $grants;
        }
        foreach (self::effectiveRevisionSubmissions(['assignment_id' => $assignmentId], 'enrollment_id', $enrollmentIds->all()) as $enrollmentId) {
            $grants[$enrollmentId] = ($grants[$enrollmentId] ?? 0) + 1;
        }

        return $grants;
    }

    /**
     * Effective revision grants keyed by assignment id, for one
     * enrollment (batch form of revisionGrantsFor).
     *
     * @param  iterable<int>  $assignmentIds
     * @return array<int, int>
     */
    public static function revisionGrantsByAssignment(int $enrollmentId, iterable $assignmentIds): array
    {
        $assignmentIds = collect($assignmentIds)->map(fn ($id) => (int) $id)->unique()->values();
        $grants = $assignmentIds->mapWithKeys(fn (int $id) => [$id => 0])->all();
        if ($assignmentIds->isEmpty()) {
            return $grants;
        }
        foreach (self::effectiveRevisionSubmissions(['enrollment_id' => $enrollmentId], 'assignment_id', $assignmentIds->all()) as $assignmentId) {
            $grants[$assignmentId] = ($grants[$assignmentId] ?? 0) + 1;
        }

        return $grants;
    }

    /**
     * Grouping-key values of submissions whose latest review (by id)
     * requested a revision, within the given scope.
     *
     * @return list<int> one entry per granting submission
     */
    private static function effectiveRevisionSubmissions(array $scope, string $groupKey, array $groupIds): array
    {
        $reviews = InstructorReview::query()
            ->whereHas('submission', fn ($q) => $q->where($scope)->whereIn($groupKey, $groupIds))
            ->with('submission:id,enrollment_id,assignment_id')
            ->orderBy('id')
            ->get();

        return $reviews
            ->groupBy('submission_id')
            ->map->last()
            ->filter(fn (InstructorReview $review) => $review->decision === 'revision_requested' && $review->submission !== null)
            ->map(fn (InstructorReview $review) => (int) $review->submission->{$groupKey})
            ->values()
            ->all();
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
