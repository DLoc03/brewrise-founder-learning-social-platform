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
use App\Models\InstructorReview;
use App\Models\Lesson;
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
        foreach (['instructions', 'due_at', 'max_attempts'] as $field) {
            if ($request->exists($field)) {
                $validated[$field] = $request->input($field);
            }
        }

        $hasSubmissions = $assignment->submissions()->exists();
        if ($hasSubmissions) {
            // Title/instructions/sort order stay free; deadline, late
            // policy, attempt cap and the A2 submission configuration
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

        $before = $assignment->only(['title', 'instructions', 'required', 'sort_order', 'path_module_id', 'due_at', 'late_policy', 'max_attempts', 'submission_modes', 'allowed_file_types', 'max_file_size_mb', 'max_files']);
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

        // Revision grants per enrollment in one query (see
        // Assignment::revisionGrantsFor for the grant rule).
        $grants = InstructorReview::query()
            ->where('decision', 'revision_requested')
            ->whereHas('submission', fn ($q) => $q
                ->where('assignment_id', $assignment->id)
                ->whereIn('enrollment_id', $enrollments->pluck('id')))
            ->with('submission:id,enrollment_id')
            ->get()
            ->groupBy(fn (InstructorReview $review) => $review->submission->enrollment_id)
            ->map->count();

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

        $learners = $query->get()
            ->filter(fn (Enrollment $enrollment) => $enrollment->user !== null && $enrollment->cohort !== null)
            ->map(function (Enrollment $enrollment) use ($progress) {
                $summary = $progress->summary($enrollment);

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
                ];
            })->values();

        return response()->json([
            'courses' => $courses,
            'learners' => $learners,
            'counts' => [
                'total' => $learners->count(),
                'active' => $learners->where('enrollment_status', 'active')->count(),
                'completed' => $learners->where('enrollment_status', 'completed')->count(),
            ],
        ]);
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

        return $request->validate([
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
        ]);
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
        $payload['learners_submitted_count'] = $submitted;
        $payload['learners_not_submitted_count'] = max(0, $enrollmentIds->count() - $submitted);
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
