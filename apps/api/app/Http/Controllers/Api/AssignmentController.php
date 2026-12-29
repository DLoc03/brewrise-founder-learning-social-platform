<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Cohort;
use App\Models\CohortAssignmentDeadline;
use App\Models\CohortInstructor;
use App\Models\Submission;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\LearningPath;
use App\Models\PathModule;
use App\Services\ActingContext;
use App\Services\LearningProgress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A1 assignment management for instructors.
 *
 * Read access: instructor or organization_admin acting context of the
 * assignment's organization (organization admins are view-only in A1).
 * Write access: instructor acting context only. Every lookup is scoped
 * to the acting organization, so cross-organization ids are refused.
 */
class AssignmentController extends Controller
{
    public function index(Request $request, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);

        $assignments = Assignment::query()
            ->where('organization_id', $organizationId)
            ->with([
                'module:id,organization_id,learning_path_id,title,sort_order',
                'module.learningPath:id,organization_id,title,slug',
                'cohortDeadlines.cohort:id,name,learning_path_id',
                'creator:id,name',
            ])
            ->withCount('submissions')
            ->orderBy('path_module_id')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(fn (Assignment $assignment) => $this->payload($assignment, $request, $role));

        // Every module in the organization, so the first assignment can be
        // created before any assignment exists to derive modules from.
        $modules = PathModule::query()
            ->where('organization_id', $organizationId)
            ->with(['learningPath:id,organization_id,title,slug', 'lessons:id,organization_id,path_module_id,title,sort_order,status'])
            ->orderBy('learning_path_id')->orderBy('sort_order')->orderBy('id')
            ->get(['id', 'organization_id', 'learning_path_id', 'title', 'sort_order']);

        return response()->json([
            'assignments' => $assignments,
            'modules' => $modules,
            'can_manage' => $role === 'instructor',
        ]);
    }

    /** Detail for one assignment; cross-organization ids look nonexistent. */
    public function show(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        abort_unless($assignment->organization_id === $organizationId, 404, 'The assignment was not found.');

        $modules = PathModule::query()
            ->where('organization_id', $organizationId)
            ->with('learningPath:id,organization_id,title,slug')
            ->orderBy('learning_path_id')->orderBy('sort_order')->orderBy('id')
            ->get(['id', 'organization_id', 'learning_path_id', 'title', 'sort_order']);

        return response()->json([
            'assignment' => $this->payload($assignment, $request, $role),
            'modules' => $modules,
            'can_manage' => $role === 'instructor',
        ]);
    }

    public function store(Request $request, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        $validated = $this->validateFields($request, creating: true);

        $module = PathModule::find($validated['path_module_id']);
        if (! $module) {
            throw ValidationException::withMessages(['path_module_id' => ['The selected module does not exist.']]);
        }
        abort_unless($module->organization_id === $organizationId, 403, 'The module scope is not available.');

        $assignment = Assignment::create([
            'organization_id' => $organizationId,
            'path_module_id' => $module->id,
            'title' => $validated['title'],
            'instructions' => $validated['instructions'] ?? null,
            'required' => $validated['required'] ?? true,
            'sort_order' => $validated['sort_order'] ?? ((int) Assignment::query()->where('path_module_id', $module->id)->max('sort_order') + 1),
            'due_at' => $validated['due_at'] ?? null,
            'late_policy' => $validated['late_policy'] ?? 'allow_late',
            'max_attempts' => $validated['max_attempts'] ?? null,
            'submission_modes' => $validated['submission_modes'] ?? Assignment::SUBMISSION_MODES,
            'allowed_file_types' => $validated['allowed_file_types'] ?? Assignment::SYSTEM_FILE_TYPES,
            'max_file_size_mb' => $validated['max_file_size_mb'] ?? Assignment::DEFAULT_MAX_FILE_SIZE_MB,
            'max_files' => $validated['max_files'] ?? Assignment::DEFAULT_MAX_FILES,
            // A3 grading config: fixed 100-point scale; omitted mode
            // keeps the legacy pass/fail behaviour.
            'grading_mode' => $validated['grading_mode'] ?? 'pass_fail',
            'max_score' => Assignment::MAX_SCORE,
            'passing_score' => $validated['passing_score'] ?? Assignment::DEFAULT_PASSING_SCORE,
            'rubric' => $validated['rubric'] ?? null,
            // New assignments start as drafts; learners see them only
            // after an explicit publish.
            'status' => 'draft',
            'created_by' => $request->user()->id,
        ]);

        AuditLog::record($request->user(), $contexts->current($request), 'assignment.created', 'assignment', $assignment->id, [
            'title' => $assignment->title, 'path_module_id' => $module->id,
        ]);

        return response()->json(['assignment' => $this->payload($assignment->fresh(), $request, 'instructor')], 201);
    }

    public function update(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        $this->assertInOrganization($assignment, $organizationId);
        $validated = $this->validateFields($request, creating: false);

        // Nullable fields may be explicitly cleared with null; validated()
        // drops absent keys, so re-attach present-but-null values.
        foreach (['instructions', 'due_at', 'max_attempts', 'rubric'] as $field) {
            if ($request->exists($field)) {
                $validated[$field] = $request->input($field);
            }
        }

        $hasSubmissions = $assignment->submissions()->exists();
        if ($hasSubmissions) {
            // Title/instructions/sort order stay free; deadline, late
            // policy, attempt cap, the A3 grading configuration (mode,
            // passing score, rubric - applies to future reviews only,
            // published reviews keep their snapshot) and the A2
            // submission configuration
            // (modes, file types, size/count caps) may change (audited
            // below, applies to future submissions only, never
            // invalidating earlier ones). Required flag and containing
            // module are locked once learners have submitted.
            if (array_key_exists('required', $validated)
                && (bool) $validated['required'] !== (bool) $assignment->required) {
                throw ValidationException::withMessages([
                    'required' => ['The required flag cannot change after learners have submitted. Archive this assignment and create a new one instead.'],
                ]);
            }
            if (array_key_exists('path_module_id', $validated)
                && (int) $validated['path_module_id'] !== (int) $assignment->path_module_id) {
                throw ValidationException::withMessages([
                    'path_module_id' => ['The module cannot change after learners have submitted. Archive this assignment and create a new one instead.'],
                ]);
            }
        }

        if (array_key_exists('path_module_id', $validated)
            && (int) $validated['path_module_id'] !== (int) $assignment->path_module_id) {
            $module = PathModule::find($validated['path_module_id']);
            if (! $module) {
                throw ValidationException::withMessages(['path_module_id' => ['The selected module does not exist.']]);
            }
            abort_unless($module->organization_id === $organizationId, 403, 'The module scope is not available.');
        }

        $before = $assignment->only(['title', 'instructions', 'required', 'sort_order', 'path_module_id', 'due_at', 'late_policy', 'max_attempts', 'submission_modes', 'allowed_file_types', 'max_file_size_mb', 'max_files', 'grading_mode', 'max_score', 'passing_score', 'rubric']);
        $assignment->fill($validated)->save();

        AuditLog::record($request->user(), $contexts->current($request), 'assignment.updated', 'assignment', $assignment->id, [
            'before' => $this->stringifyDates($before),
            'after' => $this->stringifyDates($assignment->only(array_keys($before))),
            'had_submissions' => $hasSubmissions,
        ]);

        return response()->json(['assignment' => $this->payload($assignment->fresh(), $request, 'instructor')]);
    }

    public function publish(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        return $this->transition($request, $assignment, $contexts, 'publish');
    }

    public function archive(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        return $this->transition($request, $assignment, $contexts, 'archive');
    }

    public function reopen(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        return $this->transition($request, $assignment, $contexts, 'reopen');
    }

    /**
     * Lifecycle: draft -> published -> archived; archived reopens to
     * draft when nobody ever submitted, otherwise back to published.
     * Archived assignments keep their submission history and pending
     * submissions stay reviewable; only new submissions stop.
     */
    private function transition(Request $request, Assignment $assignment, ActingContext $contexts, string $action): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        $this->assertInOrganization($assignment, $organizationId);
        $from = $assignment->status;

        $to = match ([$action, $from]) {
            ['publish', 'draft'] => 'published',
            ['archive', 'published'] => 'archived',
            ['reopen', 'archived'] => $assignment->submissions()->exists() ? 'published' : 'draft',
            default => null,
        };
        $pastTense = ['publish' => 'published', 'archive' => 'archived', 'reopen' => 'reopened'][$action];
        abort_unless($to !== null, 422, "This assignment cannot be {$pastTense} from its current status ({$from}).");

        $assignment->status = $to;
        if ($to === 'published') {
            $assignment->published_at = $assignment->published_at ?? now();
            $assignment->archived_at = null;
        } elseif ($to === 'archived') {
            $assignment->archived_at = now();
        } else { // back to draft
            $assignment->archived_at = null;
            $assignment->published_at = null;
        }
        $assignment->save();

        AuditLog::record($request->user(), $contexts->current($request), "assignment.{$pastTense}", 'assignment', $assignment->id, [
            'from' => $from, 'to' => $to,
        ]);

        return response()->json(['assignment' => $this->payload($assignment->fresh(), $request, 'instructor')]);
    }

    /** Set or clear (due_at = null) the per-cohort deadline override. */
    public function cohortDeadline(Request $request, Assignment $assignment, Cohort $cohort, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        $this->assertInOrganization($assignment, $organizationId);
        abort_unless($cohort->organization_id === $organizationId, 403, 'The cohort scope is not available.');
        abort_unless(
            $assignment->module !== null && $cohort->learning_path_id === $assignment->module->learning_path_id,
            422,
            'The cohort does not belong to the learning path containing this assignment.'
        );

        $validated = $request->validate(['due_at' => ['present', 'nullable', 'date']]);

        $deadline = null;
        if ($validated['due_at'] === null) {
            CohortAssignmentDeadline::query()
                ->where('cohort_id', $cohort->id)
                ->where('assignment_id', $assignment->id)
                ->delete();
        } else {
            $deadline = CohortAssignmentDeadline::updateOrCreate(
                ['cohort_id' => $cohort->id, 'assignment_id' => $assignment->id],
                ['organization_id' => $organizationId, 'due_at' => $validated['due_at']]
            );
        }

        AuditLog::record($request->user(), $contexts->current($request), 'assignment.cohort_deadline_updated', 'assignment', $assignment->id, [
            'cohort_id' => $cohort->id, 'due_at' => $validated['due_at'],
        ]);

        return response()->json([
            'assignment' => $this->payload($assignment->fresh(), $request, 'instructor'),
            'cohort_deadline' => $deadline,
            'applied_due_at' => $assignment->fresh()->appliedDueAtForCohort($cohort->id)?->toJSON(),
        ]);
    }

    /**
     * Submitted / not-submitted learners for one assignment: active
     * enrollments of every cohort of the containing path, with completed
     * enrollments included and flagged. Learners who enrolled after
     * publishing still appear as not submitted.
     */
    public function learners(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        abort_unless($assignment->organization_id === $organizationId, 404, 'The assignment was not found.');
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'cohort_id' => ['nullable', 'integer'],
            'state' => ['nullable', 'in:submitted,not_submitted,all'],
        ]);
        $state = $filters['state'] ?? 'all';
        $learningPathId = $assignment->module?->learning_path_id;

        $query = Enrollment::query()
            ->where('enrollments.organization_id', $organizationId)
            ->whereIn('enrollments.status', ['active', 'completed'])
            ->whereHas('cohort', fn ($q) => $q->where('learning_path_id', $learningPathId))
            ->with([
                'user:id,name,email',
                'cohort:id,name,learning_path_id',
                'submissions' => fn ($q) => $q->where('assignment_id', $assignment->id)->with('attachments', 'links')->orderByDesc('version'),
            ])
            ->orderBy('enrollments.id');
        if (! empty($filters['cohort_id'])) {
            $query->where('enrollments.cohort_id', $filters['cohort_id']);
        }
        if (! empty($filters['search'])) {
            $term = '%'.$filters['search'].'%';
            $query->whereHas('user', fn ($q) => $q->where('name', 'like', $term)->orWhere('email', 'like', $term));
        }
        $enrollments = $query->get();

        // Effective revision grants per enrollment (see
        // Assignment::revisionGrantsFor for the grant rule; regrades do
        // not grant duplicates).
        $grants = Assignment::revisionGrantsByEnrollment($assignment->id, $enrollments->pluck('id'));

        $assignment->loadMissing('cohortDeadlines');
        // can_grade per learner/class: only an instructor assigned to
        // that cohort may grade (mirrors the queue/review scope).
        $gradeableCohortIds = $role === 'instructor'
            ? CohortInstructor::query()->where('organization_id', $organizationId)
                ->where('user_id', $request->user()->id)->pluck('cohort_id')->map(fn ($id) => (int) $id)->all()
            : [];
        $learners = $enrollments->map(function (Enrollment $enrollment) use ($assignment, $grants, $gradeableCohortIds) {
            $latest = $enrollment->submissions->first();
            $attemptsUsed = $enrollment->submissions->count();
            $attemptsLeft = $assignment->max_attempts === null
                ? null
                : max(0, $assignment->max_attempts + (int) ($grants[$enrollment->id] ?? 0) - $attemptsUsed);

            return [
                'enrollment_id' => $enrollment->id,
                'user' => ['id' => $enrollment->user->id, 'name' => $enrollment->user->name, 'email' => $enrollment->user->email],
                'cohort' => ['id' => $enrollment->cohort->id, 'name' => $enrollment->cohort->name],
                'enrollment_status' => $enrollment->status,
                'completed' => $enrollment->status === 'completed',
                'state' => $latest ? 'submitted' : 'not_submitted',
                'latest_status' => $latest?->status,
                'attempts_used' => $attemptsUsed,
                'attempts_left' => $attemptsLeft,
                'latest_submission' => $latest,
                'submitted_at' => $latest?->submitted_at?->toJSON(),
                'is_late' => (bool) ($latest?->is_late ?? false),
                'applied_due_at' => $assignment->appliedDueAtForCohort($enrollment->cohort_id)?->toJSON(),
                'can_grade' => in_array((int) $enrollment->cohort_id, $gradeableCohortIds, true),
                'latest_submission_id' => $latest?->id,
            ];
        });

        $counts = [
            'submitted' => $learners->where('state', 'submitted')->count(),
            'not_submitted' => $learners->where('state', 'not_submitted')->count(),
            'total' => $learners->count(),
        ];
        if ($state !== 'all') {
            $learners = $learners->where('state', $state)->values();
        }

        return response()->json([
            'assignment' => $this->payload($assignment, $request, $role),
            'learners' => $learners->values(),
            'counts' => $counts,
        ]);
    }


    /**
     * A3 gradebook for one class: assignment columns (published and
     * archived, never drafts) and one row per active/completed learner
     * with the latest attempt's status and effective score per
     * assignment. Scores come from the latest review's snapshot, so
     * later grading-config edits do not rewrite the book. The cohort's
     * instructor may grade (can_grade=true); organization admins view
     * only. Cross-organization cohorts look nonexistent (404).
     */
    public function gradebook(Request $request, Cohort $cohort, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        abort_unless($cohort->organization_id === $organizationId, 404, 'The class was not found.');
        $canGrade = $role === 'instructor'
            && $cohort->instructors()->where('user_id', $request->user()->id)->exists();
        abort_unless($canGrade || $role === 'organization_admin', 403, 'The class scope is not available.');

        $assignments = Assignment::query()
            ->where('organization_id', $organizationId)
            ->whereIn('status', ['published', 'archived'])
            ->whereHas('module', fn ($q) => $q->where('learning_path_id', $cohort->learning_path_id))
            ->orderBy('path_module_id')->orderBy('sort_order')->orderBy('id')
            ->get();
        $enrollments = Enrollment::query()
            ->where('organization_id', $organizationId)
            ->where('cohort_id', $cohort->id)
            ->whereIn('status', ['active', 'completed'])
            ->with('user:id,name,email')
            ->orderBy('id')
            ->get()
            ->filter(fn (Enrollment $enrollment) => $enrollment->user !== null)
            ->values();

        $submissions = Submission::query()
            ->whereIn('enrollment_id', $enrollments->pluck('id'))
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->with(['reviews' => fn ($q) => $q->orderBy('id')])
            ->orderBy('version')->orderBy('id')
            ->get()
            ->groupBy(fn (Submission $submission) => $submission->enrollment_id.':'.$submission->assignment_id);

        $learners = $enrollments->map(function (Enrollment $enrollment) use ($assignments, $submissions) {
            $results = [];
            $scores = [];
            foreach ($assignments as $assignment) {
                $attempts = $submissions[$enrollment->id.':'.$assignment->id] ?? collect();
                $latest = $attempts->last();
                $review = $latest?->reviews->last();
                $score = $review?->score === null ? null : (float) $review->score;
                if ($score !== null) {
                    $scores[] = $score;
                }
                $results[$assignment->id] = [
                    'status' => $latest?->status ?? 'not_submitted',
                    'score' => $score,
                    'max_score' => $review?->max_score_snapshot === null
                        ? Assignment::MAX_SCORE : (float) $review->max_score_snapshot,
                    'passing_score' => $review?->passing_score_snapshot === null
                        ? $assignment->passingScore() : (float) $review->passing_score_snapshot,
                    'decision' => $review?->decision,
                    'attempts' => $attempts->count(),
                    'submitted_at' => $latest?->submitted_at?->toJSON(),
                    'submission_id' => $latest?->id,
                    'review_id' => $review?->id,
                ];
            }

            return [
                'user_id' => $enrollment->user_id,
                'name' => $enrollment->user->name,
                'email' => $enrollment->user->email,
                'enrollment_id' => $enrollment->id,
                'enrollment_status' => $enrollment->status,
                'average_score' => $scores === [] ? null : round(array_sum($scores) / count($scores), 2),
                'results' => (object) $results,
            ];
        })->values();

        return response()->json([
            'cohort' => [
                'id' => $cohort->id,
                'name' => $cohort->name,
                'learning_path_id' => $cohort->learning_path_id,
            ],
            'assignments' => $assignments->map(fn (Assignment $assignment) => array_merge([
                'id' => $assignment->id,
                'title' => $assignment->title,
                'status' => $assignment->status,
                'required' => (bool) $assignment->required,
            ], $assignment->gradingConfig()))->values(),
            'learners' => $learners,
            'can_grade' => $canGrade,
            'acting_role' => $role,
        ]);
    }

    /**
     * Learner statistics by course/cohort for the teaching space.
     * This is separate from the per-assignment submitted list: one row
     * per enrollment in the acting organization, with course progress.
     */
    public function courseLearners(Request $request, ActingContext $contexts, LearningProgress $progress): JsonResponse
    {
        [$organizationId] = $this->readContext($request, $contexts);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'learning_path_id' => ['nullable', 'integer'],
            'cohort_id' => ['nullable', 'integer'],
            'status' => ['nullable', 'in:active,completed,all'],
        ]);

        $courses = LearningPath::query()
            ->where('organization_id', $organizationId)
            ->with('cohorts:id,organization_id,learning_path_id,name,status')
            ->orderBy('id')
            ->get(['id', 'organization_id', 'title'])
            ->map(fn (LearningPath $path) => [
                'id' => $path->id,
                'title' => $path->title,
                'cohorts' => $path->cohorts->map(fn (Cohort $cohort) => [
                    'id' => $cohort->id, 'name' => $cohort->name, 'status' => $cohort->status,
                ])->values(),
            ])->values();

        $query = Enrollment::query()
            ->where('enrollments.organization_id', $organizationId)
            ->whereIn('enrollments.status', ['active', 'completed'])
            ->whereHas('cohort', function ($q) use ($filters, $organizationId) {
                $q->where('organization_id', $organizationId);
                if (! empty($filters['learning_path_id'])) {
                    $q->where('learning_path_id', $filters['learning_path_id']);
                }
            })
            ->with(['user:id,name,email', 'cohort:id,name,learning_path_id', 'cohort.learningPath:id,title'])
            ->orderBy('enrollments.id');
        if (! empty($filters['cohort_id'])) {
            $query->where('enrollments.cohort_id', $filters['cohort_id']);
        }
        if (! empty($filters['status']) && $filters['status'] !== 'all') {
            $query->where('enrollments.status', $filters['status']);
        }
        if (! empty($filters['search'])) {
            $term = '%'.$filters['search'].'%';
            $query->whereHas('user', fn ($q) => $q->where('name', 'like', $term)->orWhere('email', 'like', $term));
        }

        $enrollments = $query->get()
            ->filter(fn (Enrollment $enrollment) => $enrollment->user !== null && $enrollment->cohort !== null)
            ->values();
        $stats = $this->learnerStats($enrollments);
        $learners = $enrollments
            ->map(function (Enrollment $enrollment) use ($progress, $stats) {
                $summary = $progress->summary($enrollment);
                $learnerStats = $stats[$enrollment->id];

                return [
                    'enrollment_id' => $enrollment->id,
                    'user' => ['id' => $enrollment->user->id, 'name' => $enrollment->user->name, 'email' => $enrollment->user->email],
                    'course' => ['id' => $enrollment->cohort->learning_path_id, 'title' => $enrollment->cohort->learningPath?->title],
                    'cohort' => ['id' => $enrollment->cohort->id, 'name' => $enrollment->cohort->name],
                    'enrollment_status' => $enrollment->status,
                    'progress_percent' => $summary['percent'],
                    'lessons_completed' => $summary['lessons_completed'],
                    'lessons_total' => $summary['lessons_total'],
                    'assignments_approved' => $summary['assignments_approved'],
                    'assignments_total' => $summary['assignments_total'],
                    'completed' => $summary['completed'],
                    'enrolled_at' => $learnerStats['enrolled_at'],
                    'days_enrolled' => $learnerStats['days_enrolled'],
                    'last_activity_at' => $learnerStats['last_activity_at'],
                    'is_slow' => $learnerStats['is_slow'],
                    'slow_reasons' => $learnerStats['slow_reasons'],
                    'overdue_assignments' => $learnerStats['overdue_assignments'],
                    'pending_submissions_count' => $learnerStats['pending_submissions_count'],
                ];
            })->values();

        return response()->json([
            'courses' => $courses,
            'learners' => $learners,
            'counts' => [
                'total' => $learners->count(),
                'active' => $learners->where('enrollment_status', 'active')->count(),
                'completed' => $learners->where('enrollment_status', 'completed')->count(),
                'slow' => $learners->where('is_slow', true)->count(),
            ],
        ]);
    }



    /**
     * Teaching-space overview (Steps 2-6 read model): organization-scoped
     * counts, course/class summaries, slow learners and a capped todo
     * preview. Instructors and organization admins may read; admins are
     * view-only (can_manage=false). Pending-review scope is the cohorts
     * the instructor may grade; admins see the whole organization.
     */
    public function overview(Request $request, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        $data = $this->teachingSpaceData($organizationId, $role, $request);
        $todo = $this->todoPayload($organizationId, $role, $request, $data['enrollments'], $data['stats'], 20);
        $slowLearners = $this->slowLearnerRows($data['enrollments'], $data['stats']);

        $counts = [
            'courses' => $data['courses']->count(),
            'classes' => $data['classes']->count(),
            'learners' => $data['enrollments']->count(),
            'active_learners' => $data['enrollments']->where('status', 'active')->count(),
            'completed_learners' => $data['enrollments']->where('status', 'completed')->count(),
            'slow_learners' => $slowLearners->count(),
            'pending_reviews' => $todo['counts']['pending_reviews'],
            'overdue_assignments' => $todo['counts']['overdue_assignments'],
            'upcoming_deadlines' => $todo['counts']['upcoming_deadlines'],
            'draft_assignments' => $todo['counts']['draft_assignments'],
            'assignments' => $data['assignments']->count(),
            'published_assignments' => $data['assignments']->where('status', 'published')->count(),
            'archived_assignments' => $data['assignments']->where('status', 'archived')->count(),
        ];

        return response()->json([
            'overview' => $counts,
            'counts' => $counts,
            'courses' => $data['courses']->values(),
            'classes' => $data['classes']->values(),
            'slow_learners' => $slowLearners->take(20)->values(),
            'todo' => $todo,
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]);
    }

    /** Full (uncapped) todo lists behind the overview preview. */
    public function todo(Request $request, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        $enrollments = $this->organizationEnrollments($organizationId);
        $stats = $this->learnerStats($enrollments);
        $todo = $this->todoPayload($organizationId, $role, $request, $enrollments, $stats, null);

        return response()->json(array_merge($todo, [
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]));
    }

    /** Every course (learning path) in the acting organization. */
    public function courses(Request $request, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        $data = $this->teachingSpaceData($organizationId, $role, $request);

        return response()->json([
            'courses' => $data['courses']->values(),
            'counts' => ['total' => $data['courses']->count()],
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]);
    }

    /**
     * One course with curriculum (modules, lessons, enriched assignment
     * payloads), its classes, learners and slow learners.
     * Cross-organization ids look nonexistent (404), like assignment detail.
     */
    public function course(Request $request, LearningPath $learningPath, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        abort_unless($learningPath->organization_id === $organizationId, 404, 'The course was not found.');

        $learningPath->load([
            'modules.lessons:id,organization_id,path_module_id,title,sort_order,status',
            'modules.assignments',
            'cohorts.instructors.user:id,name',
            'cohorts.learningPath:id,title',
        ]);
        $enrollments = $this->organizationEnrollments($organizationId, $learningPath->id);
        $stats = $this->learnerStats($enrollments);
        $gradeableIds = $this->gradeableCohortIds($request, $organizationId, $role);
        $assignments = Assignment::query()
            ->where('organization_id', $organizationId)
            ->whereHas('module', fn ($q) => $q->where('learning_path_id', $learningPath->id))
            ->orderBy('path_module_id')->orderBy('sort_order')->orderBy('id')->get();
        $assignmentPayloads = $assignments->map(fn (Assignment $assignment) => $this->payload($assignment, $request, $role))
            ->keyBy('id');

        $course = $this->courseSummary($learningPath, $enrollments, $stats, $assignments, $learningPath->cohorts, $gradeableIds, $role);
        $course['modules'] = $learningPath->modules->map(fn (PathModule $module) => [
            'id' => $module->id,
            'title' => $module->title,
            'summary' => $module->summary,
            'sort_order' => $module->sort_order,
            'lessons' => $module->lessons->map(fn (Lesson $lesson) => [
                'id' => $lesson->id, 'title' => $lesson->title,
                'sort_order' => $lesson->sort_order, 'status' => $lesson->status,
            ])->values(),
            'assignments' => $module->assignments
                ->map(fn (Assignment $assignment) => $assignmentPayloads[$assignment->id] ?? null)
                ->filter()->values(),
        ])->values();

        $classes = $learningPath->cohorts
            ->map(fn (Cohort $cohort) => $this->classSummary(
                $cohort,
                $enrollments->where('cohort_id', $cohort->id),
                $stats,
                $gradeableIds,
                $role,
                $request->user()->id
            ))->values();
        $learners = $enrollments->map(fn (Enrollment $enrollment) => $this->learnerRow($enrollment, $stats[$enrollment->id]))->values();
        $slowLearners = $this->slowLearnerRows($enrollments, $stats);

        return response()->json([
            'course' => $course,
            'classes' => $classes,
            'learners' => $learners,
            'slow_learners' => $slowLearners->values(),
            'counts' => $course['counts'],
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]);
    }

    /** Every class (cohort) in the acting organization, filterable by course. */
    public function classes(Request $request, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        $filters = $request->validate([
            'course_id' => ['nullable', 'integer'],
            'learning_path_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'string', 'max:40'],
        ]);
        $courseId = $filters['course_id'] ?? $filters['learning_path_id'] ?? null;

        $data = $this->teachingSpaceData($organizationId, $role, $request);
        $classes = $data['classes']
            ->when($courseId, fn ($rows) => $rows->where('learning_path_id', (int) $courseId))
            ->when(! empty($filters['status']), fn ($rows) => $rows->where('status', $filters['status']))
            ->when(! empty($filters['search']), fn ($rows) => $rows->filter(
                fn ($row) => str_contains(mb_strtolower($row['name']), mb_strtolower($filters['search']))
            ))
            ->values();

        return response()->json([
            'classes' => $classes,
            'courses' => $data['courses']->map(fn ($course) => ['id' => $course['id'], 'title' => $course['title']])->values(),
            'counts' => [
                'total' => $classes->count(),
                'learners' => $classes->sum('learners_count'),
                'slow_learners' => $classes->sum('slow_learners_count'),
            ],
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]);
    }

    /**
     * One class with its learners (progress + slow-learner flags), the
     * course assignments with class-scoped counts/applied deadlines, and
     * its slow learners. Cross-organization ids are 404.
     */
    public function classDetail(Request $request, Cohort $cohort, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        abort_unless($cohort->organization_id === $organizationId, 404, 'The class was not found.');

        $cohort->load(['learningPath:id,organization_id,title,slug,status', 'instructors.user:id,name']);
        $enrollments = $this->organizationEnrollments($organizationId, null, $cohort->id);
        $stats = $this->learnerStats($enrollments);
        $gradeableIds = $this->gradeableCohortIds($request, $organizationId, $role);

        $assignments = Assignment::query()
            ->where('organization_id', $organizationId)
            ->whereHas('module', fn ($q) => $q->where('learning_path_id', $cohort->learning_path_id))
            ->with('cohortDeadlines')
            ->orderBy('path_module_id')->orderBy('sort_order')->orderBy('id')->get();

        // Class-scoped distinct-learner counts per assignment.
        $enrollmentIds = $enrollments->pluck('id');
        $submissions = Submission::query()
            ->whereIn('enrollment_id', $enrollmentIds)
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->orderBy('version')
            ->get(['id', 'enrollment_id', 'assignment_id', 'status', 'version']);
        $assignmentRows = $assignments->map(function (Assignment $assignment) use ($request, $role, $cohort, $enrollments, $submissions) {
            $payload = $this->payload($assignment, $request, $role);
            $rows = $submissions->where('assignment_id', $assignment->id);
            $latestByEnrollment = $rows->groupBy('enrollment_id')->map->last();
            $submitted = $rows->pluck('enrollment_id')->unique()->count();
            $payload['applied_due_at'] = $assignment->appliedDueAtForCohort($cohort->id)?->toJSON();
            $payload['class_applied_due_at'] = $payload['applied_due_at'];
            $payload['class_counts'] = [
                'learners_total' => $enrollments->count(),
                'learners_submitted' => $submitted,
                'learners_not_submitted' => max(0, $enrollments->count() - $submitted),
                'pending_learners' => $latestByEnrollment->where('status', 'submitted')->count(),
                'approved_learners' => $rows->where('status', 'approved')->pluck('enrollment_id')->unique()->count(),
                'revision_requested_learners' => $latestByEnrollment->where('status', 'revision_requested')->count(),
            ];

            return $payload;
        })->values();

        $class = $this->classSummary($cohort, $enrollments, $stats, $gradeableIds, $role, $request->user()->id);
        $learners = $enrollments->map(fn (Enrollment $enrollment) => $this->learnerRow($enrollment, $stats[$enrollment->id]))->values();
        $slowLearners = $this->slowLearnerRows($enrollments, $stats);

        return response()->json([
            'class' => $class,
            'course' => [
                'id' => $cohort->learning_path_id,
                'title' => $cohort->learningPath?->title,
                'slug' => $cohort->learningPath?->slug,
                'status' => $cohort->learningPath?->status,
            ],
            'learners' => $learners,
            'slow_learners' => $slowLearners->values(),
            'assignments' => $assignmentRows,
            'counts' => $class['counts'],
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]);
    }

    /** Shared read model for overview / course list / class list. */
    private function teachingSpaceData(int $organizationId, string $role, Request $request): array
    {
        $paths = LearningPath::query()
            ->where('organization_id', $organizationId)
            ->with([
                'modules.lessons:id,path_module_id',
                'modules.assignments:id,path_module_id,status',
                'cohorts.instructors.user:id,name',
                'cohorts.learningPath:id,title',
            ])
            ->orderBy('title')->orderBy('id')->get();
        $enrollments = $this->organizationEnrollments($organizationId);
        $stats = $this->learnerStats($enrollments);
        $gradeableIds = $this->gradeableCohortIds($request, $organizationId, $role);
        $assignments = Assignment::query()->where('organization_id', $organizationId)
            ->with('module:id,learning_path_id')->get();

        $courses = $paths->map(fn (LearningPath $path) => $this->courseSummary(
            $path,
            $enrollments->filter(fn (Enrollment $enrollment) => $enrollment->cohort?->learning_path_id === $path->id),
            $stats,
            $assignments->filter(fn (Assignment $assignment) => $assignment->module?->learning_path_id === $path->id),
            $path->cohorts,
            $gradeableIds,
            $role
        ));
        $classes = $paths->flatMap(fn (LearningPath $path) => $path->cohorts->map(
            fn (Cohort $cohort) => $this->classSummary(
                $cohort,
                $enrollments->where('cohort_id', $cohort->id),
                $stats,
                $gradeableIds,
                $role,
                $request->user()->id
            )
        ));

        return compact('paths', 'enrollments', 'stats', 'assignments', 'courses', 'classes');
    }

    private function organizationEnrollments(int $organizationId, ?int $learningPathId = null, ?int $cohortId = null)
    {
        return Enrollment::query()
            ->where('enrollments.organization_id', $organizationId)
            ->whereIn('enrollments.status', ['active', 'completed'])
            ->whereHas('cohort', function ($query) use ($organizationId, $learningPathId, $cohortId) {
                $query->where('organization_id', $organizationId);
                if ($learningPathId) {
                    $query->where('learning_path_id', $learningPathId);
                }
                if ($cohortId) {
                    $query->where('id', $cohortId);
                }
            })
            ->with(['user:id,name,email', 'cohort:id,name,learning_path_id,status', 'cohort.learningPath:id,title'])
            ->orderBy('enrollments.id')
            ->get()
            ->filter(fn (Enrollment $enrollment) => $enrollment->user !== null && $enrollment->cohort !== null)
            ->values();
    }

    /** Cohort ids this viewer may grade; empty for organization admins. */
    private function gradeableCohortIds(Request $request, int $organizationId, string $role): array
    {
        if ($role !== 'instructor') {
            return [];
        }

        return CohortInstructor::query()->where('organization_id', $organizationId)
            ->where('user_id', $request->user()->id)->pluck('cohort_id')
            ->map(fn ($id) => (int) $id)->all();
    }

    /**
     * Per-enrollment progress + slow-learner flags, computed in batch
     * from existing timestamps (no schema change).
     *
     * Slow learner: not completed AND either
     *  - an overdue required published assignment (applied cohort
     *    deadline in the past) without an approved submission, or
     *  - enrolled at least 14 days ago, exact progress below 50%, and
     *    no lesson-completion or submission activity in the last
     *    14 days (never active counts once enrolled 14+ days).
     * Drafts are not submission activity. Progress mirrors
     * LearningProgress: all lessons + required published assignments.
     *
     * @return array<int, array> keyed by enrollment id
     */
    private function learnerStats($enrollments): array
    {
        if ($enrollments->isEmpty()) {
            return [];
        }
        $now = now();
        $cutoff = $now->copy()->subDays(14);
        $cohortIds = $enrollments->pluck('cohort_id')->unique()->values();
        $pathIds = $enrollments->map(fn (Enrollment $enrollment) => $enrollment->cohort?->learning_path_id)
            ->filter()->unique()->values();

        $paths = LearningPath::query()->whereIn('id', $pathIds)->with([
            'modules.lessons:id,path_module_id',
            'modules.assignments' => fn ($query) => $query
                ->where('required', true)->where('status', 'published')
                ->select('id', 'organization_id', 'path_module_id', 'title', 'required', 'status', 'due_at')
                ->with(['cohortDeadlines' => fn ($deadlines) => $deadlines->whereIn('cohort_id', $cohortIds)]),
        ])->get()->keyBy('id');

        $lessonProgress = LessonProgress::query()
            ->whereIn('enrollment_id', $enrollments->pluck('id'))->get()->groupBy('enrollment_id');
        $submissions = Submission::query()
            ->whereIn('enrollment_id', $enrollments->pluck('id'))
            ->orderBy('version')->get()->groupBy('enrollment_id');

        $stats = [];
        foreach ($enrollments as $enrollment) {
            $path = $paths[$enrollment->cohort?->learning_path_id] ?? null;
            $lessonIds = $path ? $path->modules->flatMap->lessons->pluck('id') : collect();
            $requiredAssignments = $path ? $path->modules->flatMap->assignments : collect();
            $progressRows = $lessonProgress[$enrollment->id] ?? collect();
            $submissionRows = $submissions[$enrollment->id] ?? collect();

            $completedLessonIds = $progressRows->where('status', 'completed')->pluck('lesson_id')
                ->intersect($lessonIds)->unique();
            $approvedAssignmentIds = $submissionRows->groupBy('assignment_id')->map->last()
                ->where('status', 'approved')->pluck('assignment_id')
                ->intersect($requiredAssignments->pluck('id'))->unique();
            $total = $lessonIds->count() + $requiredAssignments->count();
            $done = $completedLessonIds->count() + $approvedAssignmentIds->count();
            $completed = $enrollment->status === 'completed' || ($total > 0 && $done === $total);

            $overdue = $requiredAssignments
                ->filter(function (Assignment $assignment) use ($enrollment, $approvedAssignmentIds, $now) {
                    $dueAt = $assignment->appliedDueAtForCohort($enrollment->cohort_id);

                    return $dueAt !== null && $dueAt->lt($now)
                        && ! $approvedAssignmentIds->contains($assignment->id);
                })
                ->map(fn (Assignment $assignment) => [
                    'id' => $assignment->id,
                    'title' => $assignment->title,
                    'applied_due_at' => $assignment->appliedDueAtForCohort($enrollment->cohort_id)?->toJSON(),
                ])->values();

            $activityTimes = collect()
                ->merge($progressRows->map(fn ($row) => $row->completed_at ?? $row->updated_at))
                ->merge($submissionRows->map(fn ($row) => $row->submitted_at ?? $row->created_at))
                ->filter();
            $lastActivity = $activityTimes->sortBy(fn ($time) => $time->timestamp)->last();
            $enrolledAt = $enrollment->enrolled_at ?? $enrollment->created_at;

            $reasons = [];
            if ($overdue->isNotEmpty()) {
                $reasons[] = 'overdue_assignment';
            }
            if ($total > 0 && $done * 2 < $total
                && $enrolledAt !== null && $enrolledAt->lte($cutoff)
                && ($lastActivity === null || $lastActivity->lte($cutoff))) {
                $reasons[] = 'inactive_low_progress';
            }

            $latestByAssignment = $submissionRows->groupBy('assignment_id')->map->last();
            $stats[$enrollment->id] = [
                'progress_percent' => $total > 0 ? (int) round($done * 100 / $total) : 0,
                'lessons_completed' => $completedLessonIds->count(),
                'lessons_total' => $lessonIds->count(),
                'assignments_approved' => $approvedAssignmentIds->count(),
                'assignments_total' => $requiredAssignments->count(),
                'completed' => $completed,
                'is_slow' => ! $completed && $reasons !== [],
                'slow_reasons' => $completed ? [] : $reasons,
                'overdue_assignments' => $completed ? collect() : $overdue,
                'last_activity_at' => $lastActivity?->toJSON(),
                'enrolled_at' => $enrolledAt?->toJSON(),
                'days_enrolled' => $enrolledAt === null ? null
                    : max(0, (int) floor(($now->timestamp - $enrolledAt->timestamp) / 86400)),
                'submissions_count' => $submissionRows->count(),
                'pending_submissions_count' => $latestByAssignment->where('status', 'submitted')->count(),
            ];
        }

        return $stats;
    }

    private function learnerRow(Enrollment $enrollment, array $stats): array
    {
        return [
            'enrollment_id' => $enrollment->id,
            'user' => ['id' => $enrollment->user->id, 'name' => $enrollment->user->name, 'email' => $enrollment->user->email],
            'course' => ['id' => $enrollment->cohort->learning_path_id, 'title' => $enrollment->cohort->learningPath?->title],
            'cohort' => ['id' => $enrollment->cohort->id, 'name' => $enrollment->cohort->name],
            'class' => ['id' => $enrollment->cohort->id, 'name' => $enrollment->cohort->name],
            'enrollment_status' => $enrollment->status,
            'enrolled_at' => $stats['enrolled_at'],
            'days_enrolled' => $stats['days_enrolled'],
            'last_activity_at' => $stats['last_activity_at'],
            'progress_percent' => $stats['progress_percent'],
            'lessons_completed' => $stats['lessons_completed'],
            'lessons_total' => $stats['lessons_total'],
            'assignments_approved' => $stats['assignments_approved'],
            'assignments_total' => $stats['assignments_total'],
            'completed' => $stats['completed'],
            'is_slow' => $stats['is_slow'],
            'slow_reasons' => $stats['slow_reasons'],
            'overdue_assignments' => $stats['overdue_assignments'],
            'submissions_count' => $stats['submissions_count'],
            'pending_submissions_count' => $stats['pending_submissions_count'],
        ];
    }

    private function slowLearnerRows($enrollments, array $stats)
    {
        return $enrollments
            ->filter(fn (Enrollment $enrollment) => $stats[$enrollment->id]['is_slow'] ?? false)
            ->map(fn (Enrollment $enrollment) => $this->learnerRow($enrollment, $stats[$enrollment->id]))
            ->sortBy(fn ($row) => $row['last_activity_at'] ?? $row['enrolled_at'] ?? '')
            ->values();
    }

    private function courseSummary(LearningPath $path, $enrollments, array $stats, $assignments, $cohorts, array $gradeableIds, string $role): array
    {
        $slowCount = $enrollments->filter(fn (Enrollment $enrollment) => $stats[$enrollment->id]['is_slow'] ?? false)->count();
        $pending = $enrollments
            ->filter(fn (Enrollment $enrollment) => $role === 'organization_admin'
                || in_array((int) $enrollment->cohort_id, $gradeableIds, true))
            ->sum(fn (Enrollment $enrollment) => $stats[$enrollment->id]['pending_submissions_count'] ?? 0);
        $counts = [
            'modules' => $path->relationLoaded('modules') ? $path->modules->count() : 0,
            'lessons' => $path->relationLoaded('modules') ? $path->modules->sum(fn (PathModule $module) => $module->lessons->count()) : 0,
            'assignments' => $assignments->count(),
            'published_assignments' => $assignments->where('status', 'published')->count(),
            'draft_assignments' => $assignments->where('status', 'draft')->count(),
            'archived_assignments' => $assignments->where('status', 'archived')->count(),
            'classes' => $cohorts->count(),
            'learners' => $enrollments->count(),
            'active_learners' => $enrollments->where('status', 'active')->count(),
            'completed_learners' => $enrollments->where('status', 'completed')->count(),
            'slow_learners' => $slowCount,
            'pending_reviews' => $pending,
        ];

        return [
            'id' => $path->id,
            'organization_id' => $path->organization_id,
            'title' => $path->title,
            'slug' => $path->slug,
            'summary' => $path->summary,
            'goal' => $path->goal,
            'attainable_gate' => $path->attainable_gate,
            'status' => $path->status,
            'visibility' => $path->visibility,
            'counts' => $counts,
            'modules_count' => $counts['modules'],
            'lessons_count' => $counts['lessons'],
            'assignments_count' => $counts['assignments'],
            'classes_count' => $counts['classes'],
            'learners_count' => $counts['learners'],
            'completed_learners_count' => $counts['completed_learners'],
            'slow_learners_count' => $slowCount,
            'pending_reviews_count' => $pending,
            'average_progress_percent' => $enrollments->isEmpty() ? 0
                : (int) round($enrollments->avg(fn (Enrollment $enrollment) => $stats[$enrollment->id]['progress_percent'] ?? 0)),
        ];
    }

    private function classSummary(Cohort $cohort, $enrollments, array $stats, array $gradeableIds, string $role, int $userId): array
    {
        $instructors = $cohort->relationLoaded('instructors')
            ? $cohort->instructors->map(fn (CohortInstructor $instructor) => [
                'id' => $instructor->id,
                'user' => ['id' => $instructor->user_id, 'name' => $instructor->user?->name],
            ])->values()
            : collect();
        $canGrade = $role === 'instructor' && in_array((int) $cohort->id, $gradeableIds, true);
        $slowCount = $enrollments->filter(fn (Enrollment $enrollment) => $stats[$enrollment->id]['is_slow'] ?? false)->count();
        $pending = ($canGrade || $role === 'organization_admin')
            ? $enrollments->sum(fn (Enrollment $enrollment) => $stats[$enrollment->id]['pending_submissions_count'] ?? 0)
            : null;
        $counts = [
            'learners' => $enrollments->count(),
            'active_learners' => $enrollments->where('status', 'active')->count(),
            'completed_learners' => $enrollments->where('status', 'completed')->count(),
            'slow_learners' => $slowCount,
            'pending_reviews' => $pending,
        ];

        return [
            'id' => $cohort->id,
            'organization_id' => $cohort->organization_id,
            'learning_path_id' => $cohort->learning_path_id,
            'course_id' => $cohort->learning_path_id,
            'course' => ['id' => $cohort->learning_path_id, 'title' => $cohort->learningPath?->title],
            'name' => $cohort->name,
            'slug' => $cohort->slug,
            'status' => $cohort->status,
            'starts_at' => $cohort->starts_at?->toJSON(),
            'ends_at' => $cohort->ends_at?->toJSON(),
            'capacity' => $cohort->capacity,
            'instructors' => $instructors,
            'teaches' => $instructors->contains(fn ($instructor) => $instructor['user']['id'] === $userId),
            'can_grade' => $canGrade,
            'counts' => $counts,
            'learners_count' => $counts['learners'],
            'active_learners_count' => $counts['active_learners'],
            'completed_learners_count' => $counts['completed_learners'],
            'slow_learners_count' => $slowCount,
            'pending_reviews_count' => $pending,
            'average_progress_percent' => $enrollments->isEmpty() ? 0
                : (int) round($enrollments->avg(fn (Enrollment $enrollment) => $stats[$enrollment->id]['progress_percent'] ?? 0)),
        ];
    }

    /**
     * Todo lists: pending reviews (gradeable scope for instructors,
     * organization-wide view for admins), published assignments past
     * their applied cohort deadline with learners not yet approved,
     * deadlines in the next 14 days, slow learners and draft assignments.
     */
    private function todoPayload(int $organizationId, string $role, Request $request, $enrollments, array $stats, ?int $limit): array
    {
        $pendingQuery = Submission::query()
            ->where('submissions.organization_id', $organizationId)
            ->where('submissions.status', 'submitted')
            ->whereNotExists(function ($query) {
                $query->selectRaw('1')->from('submissions as newer')
                    ->whereColumn('newer.enrollment_id', 'submissions.enrollment_id')
                    ->whereColumn('newer.assignment_id', 'submissions.assignment_id')
                    ->whereColumn('newer.version', '>', 'submissions.version');
            });
        if ($role === 'instructor') {
            $pendingQuery->whereHas('enrollment.cohort.instructors', fn ($query) => $query->where('user_id', $request->user()->id));
        }
        $pendingReviews = $pendingQuery
            ->with([
                'assignment:id,title,path_module_id,due_at,required',
                'assignment.module:id,title,learning_path_id',
                'assignment.module.learningPath:id,title',
                'user:id,name,email',
                'enrollment.cohort:id,name,learning_path_id',
            ])
            ->orderBy('submissions.submitted_at')->orderBy('submissions.id')->get()
            ->map(fn (Submission $submission) => [
                'submission_id' => $submission->id,
                'assignment_id' => $submission->assignment_id,
                'assignment_title' => $submission->assignment?->title,
                'course' => [
                    'id' => $submission->assignment?->module?->learning_path_id,
                    'title' => $submission->assignment?->module?->learningPath?->title,
                ],
                'class' => ['id' => $submission->enrollment?->cohort?->id, 'name' => $submission->enrollment?->cohort?->name],
                'cohort' => ['id' => $submission->enrollment?->cohort?->id, 'name' => $submission->enrollment?->cohort?->name],
                'learner' => $submission->user ? [
                    'id' => $submission->user->id, 'name' => $submission->user->name, 'email' => $submission->user->email,
                ] : null,
                'enrollment_id' => $submission->enrollment_id,
                'version' => $submission->version,
                'submitted_at' => $submission->submitted_at?->toJSON(),
                'is_late' => (bool) $submission->is_late,
                'applied_due_at' => $submission->applied_due_at?->toJSON(),
                'can_grade' => $role === 'instructor',
            ]);

        [$overdue, $upcoming] = $this->deadlineRows($organizationId, $enrollments);
        $slowLearners = $this->slowLearnerRows($enrollments, $stats);
        $drafts = Assignment::query()->where('organization_id', $organizationId)->where('status', 'draft')
            ->with(['module:id,title,learning_path_id', 'module.learningPath:id,title'])
            ->orderByDesc('updated_at')->orderByDesc('id')->get()
            ->map(fn (Assignment $assignment) => [
                'assignment_id' => $assignment->id,
                'title' => $assignment->title,
                'course' => ['id' => $assignment->module?->learning_path_id, 'title' => $assignment->module?->learningPath?->title],
                'module' => ['id' => $assignment->path_module_id, 'title' => $assignment->module?->title],
                'updated_at' => $assignment->updated_at?->toJSON(),
            ]);

        $cap = fn ($rows) => ($limit === null ? $rows : $rows->take($limit))->values();

        return [
            'counts' => [
                'pending_reviews' => $pendingReviews->count(),
                'overdue_assignments' => $overdue->count(),
                'upcoming_deadlines' => $upcoming->count(),
                'slow_learners' => $slowLearners->count(),
                'draft_assignments' => $drafts->count(),
            ],
            'pending_reviews' => $cap($pendingReviews),
            'overdue_assignments' => $cap($overdue),
            'upcoming_deadlines' => $cap($upcoming),
            'slow_learners' => $cap($slowLearners),
            'draft_assignments' => $cap($drafts),
        ];
    }

    /**
     * One row per published assignment + class whose applied deadline is
     * past (with learners not yet approved) or within the next 14 days.
     *
     * @return array{0: mixed, 1: mixed} [overdue, upcoming]
     */
    private function deadlineRows(int $organizationId, $enrollments): array
    {
        $now = now();
        $assignments = Assignment::query()->where('organization_id', $organizationId)
            ->where('status', 'published')
            ->with(['module:id,title,learning_path_id', 'module.learningPath:id,title', 'cohortDeadlines'])
            ->get();
        $cohortsByPath = Cohort::query()->where('organization_id', $organizationId)
            ->orderBy('id')->get()->groupBy('learning_path_id');
        $enrollmentsByCohort = $enrollments->groupBy('cohort_id');
        $submissionRows = Submission::query()->where('organization_id', $organizationId)
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->get(['assignment_id', 'enrollment_id', 'status'])
            ->groupBy('assignment_id');

        $overdue = collect();
        $upcoming = collect();
        foreach ($assignments as $assignment) {
            $pathId = $assignment->module?->learning_path_id;
            foreach ($cohortsByPath[$pathId] ?? collect() as $cohort) {
                $dueAt = $assignment->appliedDueAtForCohort($cohort->id);
                if ($dueAt === null) {
                    continue;
                }
                $classEnrollments = $enrollmentsByCohort[$cohort->id] ?? collect();
                $rows = ($submissionRows[$assignment->id] ?? collect())
                    ->whereIn('enrollment_id', $classEnrollments->pluck('id'));
                $approved = $rows->where('status', 'approved')->pluck('enrollment_id')->unique()->count();
                $row = [
                    'assignment_id' => $assignment->id,
                    'title' => $assignment->title,
                    'required' => (bool) $assignment->required,
                    'course' => ['id' => $pathId, 'title' => $assignment->module?->learningPath?->title],
                    'class' => ['id' => $cohort->id, 'name' => $cohort->name],
                    'cohort' => ['id' => $cohort->id, 'name' => $cohort->name],
                    'applied_due_at' => $dueAt->toJSON(),
                    'learners_total' => $classEnrollments->count(),
                    'learners_submitted' => $rows->pluck('enrollment_id')->unique()->count(),
                    'learners_approved' => $approved,
                    'learners_not_approved' => max(0, $classEnrollments->count() - $approved),
                ];
                if ($dueAt->lt($now) && $row['learners_not_approved'] > 0) {
                    $overdue->push($row);
                } elseif ($dueAt->gte($now) && $dueAt->lte($now->copy()->addDays(14))) {
                    $upcoming->push($row);
                }
            }
        }

        return [
            $overdue->sortBy('applied_due_at')->values(),
            $upcoming->sortBy('applied_due_at')->values(),
        ];
    }

    /**
     * Mẫu A ordering: the client sends the complete ordered id list for
     * one scope (assignments/lessons inside a chapter, chapters inside a
     * course); the server renumbers sort_order 1..n in a transaction so
     * positions never duplicate. Instructor-only, organization-scoped:
     * a scope from another organization is refused, and an id list that
     * is not exactly the scope's current set is a 422 (nothing changes).
     */
    public function reorderAssignments(Request $request, PathModule $module, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        abort_unless($module->organization_id === $organizationId, 403, 'The module scope is not available.');

        return $this->reorder($request, $contexts, Assignment::class,
            Assignment::query()->where('organization_id', $organizationId)->where('path_module_id', $module->id),
            'assignment_ids', 'assignments.reordered', 'path_module', $module->id);
    }

    public function reorderLessons(Request $request, PathModule $module, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        abort_unless($module->organization_id === $organizationId, 403, 'The module scope is not available.');

        return $this->reorder($request, $contexts, Lesson::class,
            Lesson::query()->where('organization_id', $organizationId)->where('path_module_id', $module->id),
            'lesson_ids', 'lessons.reordered', 'path_module', $module->id);
    }

    public function reorderModules(Request $request, LearningPath $learningPath, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        abort_unless($learningPath->organization_id === $organizationId, 403, 'The learning path scope is not available.');

        return $this->reorder($request, $contexts, PathModule::class,
            PathModule::query()->where('organization_id', $organizationId)->where('learning_path_id', $learningPath->id),
            'module_ids', 'modules.reordered', 'learning_path', $learningPath->id);
    }

    private function reorder(Request $request, ActingContext $contexts, string $model, $scope, string $field, string $action, string $subjectType, int $subjectId): JsonResponse
    {
        $validated = $request->validate([
            $field => ['required', 'array', 'min:1'],
            $field.'.*' => ['integer', 'distinct'],
        ]);
        $ids = array_map('intval', $validated[$field]);
        $currentIds = $scope->pluck('id')->map(fn ($id) => (int) $id)->all();
        $sortedIds = $ids;
        $sortedCurrent = $currentIds;
        sort($sortedIds);
        sort($sortedCurrent);
        if ($sortedIds !== $sortedCurrent) {
            throw ValidationException::withMessages([
                $field => ['The order must list every item in this scope exactly once. Reload and try again.'],
            ]);
        }

        DB::transaction(function () use ($model, $ids) {
            foreach ($ids as $index => $id) {
                $model::query()->whereKey($id)->update(['sort_order' => $index + 1]);
            }
        });

        AuditLog::record($request->user(), $contexts->current($request), $action, $subjectType, $subjectId, [
            'ordered_ids' => $ids,
        ]);

        return response()->json([
            'order' => collect($ids)->map(fn ($id, $index) => ['id' => $id, 'sort_order' => $index + 1])->values(),
        ]);
    }

    public function destroy(Request $request, Assignment $assignment, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->writeContext($request, $contexts);
        $this->assertInOrganization($assignment, $organizationId);
        abort_if(
            $assignment->submissions()->exists(),
            422,
            'This assignment already has submissions and cannot be deleted. Archive it instead.'
        );

        $assignment->delete(); // soft delete; history rows stay intact
        AuditLog::record($request->user(), $contexts->current($request), 'assignment.deleted', 'assignment', $assignment->id, [
            'title' => $assignment->title, 'status' => $assignment->status,
        ]);

        return response()->json(['deleted' => true, 'id' => $assignment->id]);
    }

    private function validateFields(Request $request, bool $creating): array
    {
        $sometimes = $creating ? [] : ['sometimes'];

        // Normalize A2 config lists (case/whitespace/duplicates) before
        // validation so the whitelist checks see canonical values.
        foreach (['submission_modes', 'allowed_file_types'] as $field) {
            if (is_array($request->input($field))) {
                $request->merge([$field => array_values(array_unique(array_map(
                    fn ($value) => is_string($value) ? strtolower(trim($value)) : $value,
                    $request->input($field)
                )))]);
            }
        }

        $validated = $request->validate([
            'path_module_id' => [...($creating ? ['required'] : $sometimes), 'integer'],
            'title' => [...($creating ? ['required'] : $sometimes), 'string', 'max:255'],
            'instructions' => ['nullable', 'string'],
            'required' => ['sometimes', 'boolean'],
            // sort_order column is not nullable; only creation may omit/null it.
            'sort_order' => $creating ? ['sometimes', 'nullable', 'integer', 'min:0'] : ['sometimes', 'integer', 'min:0'],
            'due_at' => ['sometimes', 'nullable', 'date'],
            'late_policy' => ['sometimes', 'in:'.implode(',', Assignment::LATE_POLICIES)],
            'max_attempts' => ['sometimes', 'nullable', 'integer', 'min:1'],
            // A2 submission configuration: instructors narrow inside the
            // system whitelist; max_file_size_mb may be set above the
            // 25 MB system cap but the effective cap is always clamped
            // (Assignment::effectiveMaxFileSizeMb).
            'submission_modes' => ['sometimes', 'array', 'min:1'],
            'submission_modes.*' => ['in:'.implode(',', Assignment::SUBMISSION_MODES)],
            'allowed_file_types' => ['sometimes', 'array', 'min:1'],
            'allowed_file_types.*' => ['in:'.implode(',', Assignment::SYSTEM_FILE_TYPES)],
            'max_file_size_mb' => ['sometimes', 'integer', 'min:1', 'max:1024'],
            'max_files' => ['sometimes', 'integer', 'min:1', 'max:50'],
            // A3 grading configuration. The scale is fixed at 100
            // (max_score is stored, never client-set); the passing
            // threshold and the optional rubric are configurable.
            'grading_mode' => ['sometimes', 'in:'.implode(',', Assignment::GRADING_MODES)],
            'passing_score' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'rubric' => ['sometimes', 'nullable', 'array', 'min:1'],
            'rubric.*.id' => ['sometimes', 'nullable'],
            'rubric.*.title' => ['required', 'string', 'max:255'],
            'rubric.*.description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'rubric.*.max_score' => ['required', 'numeric', 'gt:0', 'max:100'],
        ]);

        if (array_key_exists('passing_score', $validated)) {
            $validated['passing_score'] = round((float) $validated['passing_score'], 2);
        }
        if (array_key_exists('rubric', $validated)) {
            $validated['rubric'] = $this->validateRubric($validated['rubric']);
        }

        return $validated;
    }

    /**
     * Rubric criteria must have unique non-empty titles and sum to the
     * fixed 100-point scale. Returns the normalized criteria (or null
     * for an explicitly cleared rubric).
     */
    private function validateRubric(mixed $rubric): ?array
    {
        if ($rubric === null) {
            return null;
        }
        $criteria = Assignment::normalizeRubric($rubric);
        if ($criteria === null || count($criteria) !== count((array) $rubric)) {
            throw ValidationException::withMessages([
                'rubric' => ['Every rubric criterion needs a title and a maximum score above 0.'],
            ]);
        }
        $titles = array_map(fn ($criterion) => mb_strtolower($criterion['title']), $criteria);
        if (count($titles) !== count(array_unique($titles))) {
            throw ValidationException::withMessages([
                'rubric' => ['Rubric criterion titles must be unique.'],
            ]);
        }
        $sum = round(array_sum(array_column($criteria, 'max_score')), 2);
        if (abs($sum - Assignment::MAX_SCORE) > 0.01) {
            throw ValidationException::withMessages([
                'rubric' => ['Rubric criterion scores must add up to 100.'],
            ]);
        }

        return $criteria;
    }

    /** Assignment array with module/path, cohort overrides and learner counts. */
    private function payload(Assignment $assignment, ?Request $request = null, ?string $role = null): array
    {
        $assignment->loadMissing([
            'module:id,organization_id,learning_path_id,title,sort_order',
            'module.learningPath:id,organization_id,title,slug',
            'cohortDeadlines.cohort:id,name,learning_path_id',
            'creator:id,name',
        ]);
        if (! isset($assignment->submissions_count)) {
            $assignment->loadCount('submissions');
        }

        $payload = $assignment->toArray();
        // A2 config with defaults filled for legacy rows.
        $payload = array_merge($payload, $assignment->submissionConfig());

        // Every cohort of the containing path, with its override (if any)
        // and the deadline that actually applies to its learners.
        $learningPathId = $assignment->module?->learning_path_id;
        $cohorts = $learningPathId
            ? Cohort::query()->where('learning_path_id', $learningPathId)
                ->where('organization_id', $assignment->organization_id)
                ->orderBy('id')->get(['id', 'name', 'learning_path_id', 'status'])
            : collect();
        $payload['cohorts'] = $cohorts->map(fn (Cohort $cohort) => [
            'id' => $cohort->id,
            'name' => $cohort->name,
            'learning_path_id' => $cohort->learning_path_id,
            'status' => $cohort->status,
            'override_due_at' => $assignment->cohortDeadlines->firstWhere('cohort_id', $cohort->id)?->due_at?->toJSON(),
            'applied_due_at' => $assignment->appliedDueAtForCohort($cohort->id)?->toJSON(),
        ])->values();

        $enrollmentIds = Enrollment::query()
            ->whereIn('cohort_id', $cohorts->pluck('id'))
            ->whereIn('status', ['active', 'completed'])
            ->pluck('id');
        $submitted = $assignment->submissions()
            ->whereIn('enrollment_id', $enrollmentIds)
            ->distinct()->count('enrollment_id');
        $payload['learners_total'] = $enrollmentIds->count();
        $payload['learners_submitted_count'] = $submitted;
        $payload['learners_not_submitted_count'] = max(0, $enrollmentIds->count() - $submitted);
        // Distinct-learner outcome counts: approved counts any approved
        // attempt; pending/revision use each learner's latest attempt.
        $outcomeRows = $assignment->submissions()
            ->whereIn('enrollment_id', $enrollmentIds)
            ->orderBy('version')
            ->get(['enrollment_id', 'status', 'version']);
        $latestByEnrollment = $outcomeRows->groupBy('enrollment_id')->map->last();
        $payload['approved_learners_count'] = $outcomeRows->where('status', 'approved')
            ->pluck('enrollment_id')->unique()->count();
        $payload['pending_learners_count'] = $latestByEnrollment->where('status', 'submitted')->count();
        $payload['revision_requested_learners_count'] = $latestByEnrollment->where('status', 'revision_requested')->count();
        // Deadline summary across the containing path's classes; the
        // per-class applied deadlines stay in 'cohorts' above.
        $appliedDeadlines = $payload['cohorts']->pluck('applied_due_at')->filter()->sort()->values();
        $payload['applied_due_at'] = $assignment->due_at?->toJSON();
        $payload['earliest_cohort_due_at'] = $appliedDeadlines->first();
        $payload['next_cohort_due_at'] = $appliedDeadlines->first(fn ($dueAt) => $dueAt >= now()->toJSON());
        $payload['has_submissions'] = $assignment->submissions()->exists();
        $payload['can_manage'] = $role === null ? ($payload['can_manage'] ?? null) : $role === 'instructor';
        // pending_count: latest attempt per enrollment still awaiting
        // review, scoped to cohorts this viewer may grade (queue scope).
        // Organization admins cannot grade, so the count is null for them.
        $payload['pending_count'] = null;
        if ($request !== null && $role === 'instructor') {
            $payload['pending_count'] = Submission::query()
                ->where('submissions.assignment_id', $assignment->id)
                ->where('submissions.status', 'submitted')
                ->whereHas('enrollment.cohort.instructors', fn ($q) => $q->where('user_id', $request->user()->id))
                ->whereNotExists(function ($query) {
                    $query->selectRaw('1')->from('submissions as newer')
                        ->whereColumn('newer.enrollment_id', 'submissions.enrollment_id')
                        ->whereColumn('newer.assignment_id', 'submissions.assignment_id')
                        ->whereColumn('newer.version', '>', 'submissions.version');
                })
                ->count();
        }
        $payload['counts'] = [
            'submissions' => $payload['submissions_count'] ?? 0,
            'learners_total' => $payload['learners_total'],
            'learners_submitted' => $payload['learners_submitted_count'],
            'learners_not_submitted' => $payload['learners_not_submitted_count'],
            'approved_learners' => $payload['approved_learners_count'],
            'pending_learners' => $payload['pending_learners_count'],
            'revision_requested_learners' => $payload['revision_requested_learners_count'],
            // Gradeable-scope pending count; null for organization admins.
            'pending' => $payload['pending_count'],
        ];

        return $payload;
    }

    private function assertInOrganization(Assignment $assignment, int $organizationId): void
    {
        abort_unless($assignment->organization_id === $organizationId, 403, 'The assignment scope is not available.');
    }

    private function stringifyDates(array $values): array
    {
        return collect($values)->map(fn ($value) => $value instanceof \DateTimeInterface
            ? $value->format('Y-m-d H:i:s')
            : $value)->all();
    }

    /** @return array{0: int, 1: string} organization id and membership role */
    private function readContext(Request $request, ActingContext $contexts): array
    {
        $context = $contexts->current($request);
        $organizationId = (int) ($context['organization_id'] ?? 0);
        $role = $context['membership_role'] ?? null;
        $allowed = ($context['type'] ?? null) === 'organization'
            && in_array($role, ['instructor', 'organization_admin'], true)
            && $organizationId > 0
            && $request->user()->organizationMemberships()
                ->where('organization_id', $organizationId)
                ->where('membership_role', $role)
                ->where('status', 'active')
                ->exists();
        abort_unless($allowed, 403, 'The instructor or organization admin context is required.');

        return [$organizationId, $role];
    }

    /** Writes are instructor-only; organization admins are view-only. */
    private function writeContext(Request $request, ActingContext $contexts): int
    {
        [$organizationId, $role] = $this->readContext($request, $contexts);
        abort_unless($role === 'instructor', 403, 'Organization admins can view assignments but cannot change them.');

        return $organizationId;
    }
}
