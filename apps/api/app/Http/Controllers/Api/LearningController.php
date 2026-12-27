<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Cohort;
use App\Models\CohortAssignmentDeadline;
use App\Models\Enrollment;
use App\Models\EvidenceItem;
use App\Models\InstructorReview;
use App\Models\LearningPath;
use App\Models\Lesson;
use App\Models\Submission;
use App\Models\SubmissionAttachment;
use App\Models\SubmissionDraft;
use App\Services\ActingContext;
use App\Services\LearningProgress;
use App\Services\SubmissionContent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LearningController extends Controller
{
    public function paths(Request $request): JsonResponse
    {
        $paths = LearningPath::query()
            ->where('status', 'published')
            ->where('visibility', 'public')
            ->with('organization:id,name,slug', 'cohorts:id,organization_id,learning_path_id,name,slug,status,starts_at,ends_at')
            ->withCount('modules')
            ->orderBy('title')
            ->get();

        return response()->json(['learning_paths' => $paths]);
    }

    public function path(Request $request, LearningPath $learningPath, ActingContext $contexts): JsonResponse
    {
        $isPublic = $learningPath->status === 'published' && $learningPath->visibility === 'public';
        if (! $isPublic) {
            $user = $request->user();
            abort_unless($user, 401);
            $context = $contexts->current($request);
            $allowed = (($context['type'] ?? null) === 'platform' && $user->isPlatformAdmin())
                || $user->organizationMemberships()
                    ->where('organization_id', $learningPath->organization_id)
                    ->where('status', 'active')->exists();
            abort_unless($allowed, 403, 'The learning path scope is not available.');
        }

        $learningPath->load([
            'organization:id,name,slug',
            'modules.lessons',
            // Draft/archived assignments are never learner-visible.
            'modules.assignments' => fn ($q) => $q->where('status', 'published'),
            'cohorts.instructors.user:id,name',
        ]);

        foreach ($learningPath->modules as $module) {
            foreach ($module->assignments as $moduleAssignment) {
                $this->normalizeAssignmentConfig($moduleAssignment);
            }
        }

        return response()->json(['learning_path' => $learningPath]);
    }

    public function myLearning(Request $request, LearningProgress $progress): JsonResponse
    {
        $enrollments = $request->user()->enrollments()
            ->with('cohort.learningPath.organization:id,name,slug', 'cohort.learningPath.modules.lessons', 'cohort.learningPath.modules.assignments')
            ->orderByDesc('enrolled_at')
            ->get()
            ->map(fn (Enrollment $enrollment) => $this->enrollmentPayload($enrollment, $progress));

        return response()->json(['enrollments' => $enrollments]);
    }

    public function enroll(Request $request, Cohort $cohort, ActingContext $contexts): JsonResponse
    {
        $user = $request->user();
        abort_unless($cohort->status === 'open', 422, 'The cohort is not open for enrollment.');
        abort_unless(
            $user->roleProfiles()->where('role', 'learner')->where('status', 'active')->exists(),
            403,
            'A learner role profile is required.'
        );

        $user->organizationMemberships()->updateOrCreate(
            ['organization_id' => $cohort->organization_id, 'membership_role' => 'learner'],
            ['status' => 'active']
        );

        $enrollment = Enrollment::firstOrCreate(
            ['cohort_id' => $cohort->id, 'user_id' => $user->id],
            ['organization_id' => $cohort->organization_id, 'status' => 'active', 'enrolled_at' => now()]
        );

        AuditLog::record($user, $contexts->current($request), 'learning.enrolled', 'enrollment', $enrollment->id);

        return response()->json(['enrollment' => $enrollment->load('cohort.learningPath')], $enrollment->wasRecentlyCreated ? 201 : 200);
    }

    public function enrollment(Request $request, Enrollment $enrollment, ActingContext $contexts, LearningProgress $progress): JsonResponse
    {
        $this->authorizeEnrollmentRead($request, $enrollment, $contexts);
        $enrollment->load('cohort.learningPath.organization:id,name,slug', 'cohort.learningPath.modules.lessons', 'cohort.learningPath.modules.assignments');

        return response()->json(['enrollment' => $this->enrollmentPayload($enrollment, $progress)]);
    }

    public function completeLesson(Request $request, Enrollment $enrollment, Lesson $lesson, LearningProgress $progress): JsonResponse
    {
        $this->authorizeEnrollmentOwner($request, $enrollment);
        abort_unless($this->lessonBelongsToEnrollment($enrollment, $lesson), 403, 'The lesson scope is not available.');
        // Sequential unlock: every earlier lesson in curriculum order must be
        // completed first; completed lessons stay freely revisitable.
        $ordered = $this->orderedLessons($enrollment);
        $completedIds = $enrollment->lessonProgress()->where('status', 'completed')->pluck('lesson_id');
        foreach ($ordered as $earlier) {
            if ($earlier->id === $lesson->id) break;
            abort_unless($completedIds->contains($earlier->id), 422, 'Complete the previous lesson before starting this one.');
        }

        $enrollment->lessonProgress()->updateOrCreate(
            ['lesson_id' => $lesson->id],
            ['organization_id' => $enrollment->organization_id, 'user_id' => $request->user()->id, 'status' => 'completed', 'completed_at' => now()]
        );

        return response()->json(['progress' => $progress->refreshCompletion($enrollment)]);
    }

    /**
     * Official submission (A2): any combination of text (plain or rich
     * blocks), files (fresh uploads and/or draft attachments; editor
     * images count as files), and links, restricted to the modes the
     * assignment allows. Accepts JSON or multipart (content_blocks,
     * links, and draft_attachment_ids may arrive as JSON strings).
     * Drafts never count as attempts; a successful submit attaches the
     * listed draft files and deletes the draft.
     */
    public function submitAssignment(Request $request, Enrollment $enrollment, Assignment $assignment, LearningProgress $progress, SubmissionContent $content): JsonResponse
    {
        $this->authorizeEnrollmentOwner($request, $enrollment);
        abort_unless($assignment->organization_id === $enrollment->organization_id
            && $assignment->module?->learning_path_id === $enrollment->cohort->learning_path_id,
            403, 'The assignment scope is not available.');
        // Only published assignments accept submissions; draft and
        // archived assignments refuse new attempts (history is kept).
        abort_unless($assignment->status === 'published', 422, 'This assignment is not open for submissions.');

        $request->validate([
            'content' => ['sometimes', 'nullable', 'string'],
            'content_format' => ['sometimes', 'nullable', 'in:plain,rich'],
            'content_blocks' => ['sometimes', 'nullable'],
            'links' => ['sometimes', 'nullable'],
            'files' => ['sometimes', 'nullable'],
            'draft_attachment_ids' => ['sometimes', 'nullable'],
        ]);

        $blocks = $content->normalizeArrayInput($request->input('content_blocks'), 'content_blocks');
        $rawLinks = $content->normalizeArrayInput($request->input('links'), 'links') ?? [];
        $draftAttachmentIds = collect($content->normalizeArrayInput($request->input('draft_attachment_ids'), 'draft_attachment_ids') ?? [])
            ->map(fn ($id) => is_numeric($id) ? (int) $id : null)
            ->filter(fn ($id) => $id !== null && $id > 0)
            ->unique()->values()->all();
        $uploads = $request->file('files');
        $uploads = $uploads instanceof UploadedFile ? [$uploads] : array_values((array) ($uploads ?? []));
        foreach ($uploads as $upload) {
            if (! $upload instanceof UploadedFile) {
                throw ValidationException::withMessages(['files' => ['Attach files using the file picker.']]);
            }
        }

        // Draft attachments must be the learner's own, still on the
        // draft for this enrollment+assignment, in this organization.
        $draftAttachments = collect();
        if ($draftAttachmentIds !== []) {
            $draftAttachments = SubmissionAttachment::query()
                ->whereIn('id', $draftAttachmentIds)
                ->where('user_id', $request->user()->id)
                ->where('organization_id', $enrollment->organization_id)
                ->whereNull('submission_id')
                ->whereHas('draft', fn ($q) => $q
                    ->where('enrollment_id', $enrollment->id)
                    ->where('assignment_id', $assignment->id))
                ->get();
            if ($draftAttachments->count() !== count($draftAttachmentIds)) {
                throw ValidationException::withMessages([
                    'draft_attachment_ids' => ['One of the attached draft files is no longer available. Reload the draft and attach the file again.'],
                ]);
            }
        }

        $plainContent = is_string($request->input('content')) ? trim($request->input('content')) : '';
        $blocksText = $content->blocksText($blocks);
        $textLength = $blocks !== null && $blocksText !== ''
            ? mb_strlen($blocksText)
            : mb_strlen($plainContent);
        $hasText = $textLength > 0;
        $editorImages = $content->editorImageCount($blocks, $draftAttachmentIds);
        $fileCount = count($uploads) + $draftAttachments->count() + $editorImages;
        $hasFiles = $fileCount > 0;
        $hasLinks = $rawLinks !== [];

        if (! $hasText && ! $hasFiles && ! $hasLinks) {
            throw ValidationException::withMessages([
                'content' => ['Provide submission content, attach a file, or add a link before submitting.'],
            ]);
        }

        $modes = $assignment->submissionModeList();
        if ($hasText && ! in_array('text', $modes, true)) {
            throw ValidationException::withMessages([
                'content' => ['This assignment does not accept written submissions. Submit in the accepted form shown for this assignment.'],
            ]);
        }
        if ($hasFiles && ! in_array('file', $modes, true)) {
            throw ValidationException::withMessages([
                'files' => ['This assignment does not accept file submissions.'],
            ]);
        }
        if ($hasLinks && ! in_array('url', $modes, true)) {
            throw ValidationException::withMessages([
                'links' => ['This assignment does not accept link submissions.'],
            ]);
        }
        if ($hasText && $textLength < 10) {
            throw ValidationException::withMessages([
                'content' => ['Submission content must be at least 10 characters, including its evidence.'],
            ]);
        }
        if ($fileCount > $assignment->fileCountCap()) {
            throw ValidationException::withMessages([
                'files' => ["Attach at most {$assignment->fileCountCap()} files to this submission, including images in the editor."],
            ]);
        }

        $links = $hasLinks ? $content->validateLinks($rawLinks) : [];
        $uploadMeta = [];
        foreach ($uploads as $index => $upload) {
            $uploadMeta[$index] = $content->validateUpload($upload, $assignment, "files.{$index}");
        }
        foreach ($draftAttachments as $draftAttachment) {
            $content->validateStoredAttachment($draftAttachment, $assignment, 'draft_attachment_ids');
        }

        // Assignments sit inside their module: its lessons unlock the assignment.
        $completedIds = $enrollment->lessonProgress()->where('status', 'completed')->pluck('lesson_id');
        foreach ($assignment->module->lessons as $moduleLesson) {
            abort_unless($completedIds->contains($moduleLesson->id), 422, 'Complete the lessons in this module before submitting its assignment.');
        }
        $latest = $enrollment->submissions()->where('assignment_id', $assignment->id)->orderByDesc('version')->first();
        abort_if($latest?->status === 'approved', 422, 'This assignment is already approved.');

        // Attempt cap: max_attempts plus one granted attempt per
        // revision_requested review for this enrollment+assignment (see
        // Assignment::revisionGrantsFor). Null max_attempts is unlimited.
        $attemptsLeft = $assignment->attemptsLeftFor($enrollment->id);
        abort_if($attemptsLeft !== null && $attemptsLeft <= 0, 422, 'No submission attempts left for this assignment.');

        // Two-layer deadline: cohort override wins over the assignment
        // default. The applied deadline and late flag are frozen on the
        // submission so later deadline edits never rewrite history.
        $submittedAt = now();
        $appliedDueAt = $assignment->appliedDueAtForCohort($enrollment->cohort_id);
        $isLate = $appliedDueAt !== null && $submittedAt->gt($appliedDueAt);
        abort_if($isLate && $assignment->late_policy === 'lock_after_due', 422, 'The submission deadline has passed.');

        $version = (int) $enrollment->submissions()->where('assignment_id', $assignment->id)->max('version') + 1;
        $format = $blocks !== null ? 'rich' : ($request->input('content_format') ?? 'plain');
        $storedContent = $plainContent !== '' ? $request->input('content')
            : ($blocksText !== '' ? $blocksText : null);

        $createdAttachments = [];
        $discardedDraftFiles = [];
        try {
            $submission = DB::transaction(function () use (
                $enrollment, $assignment, $request, $version, $storedContent, $format, $blocks,
                $submittedAt, $appliedDueAt, $isLate, $links, $uploads, $uploadMeta,
                $draftAttachments, $content, &$createdAttachments, &$discardedDraftFiles
            ) {
                $submission = $enrollment->submissions()->create([
                    'organization_id' => $enrollment->organization_id,
                    'assignment_id' => $assignment->id,
                    'user_id' => $request->user()->id,
                    'version' => $version,
                    'content' => $storedContent,
                    'content_format' => $format,
                    'content_blocks' => $blocks,
                    'status' => 'submitted',
                    'submitted_at' => $submittedAt,
                    'applied_due_at' => $appliedDueAt,
                    'is_late' => $isLate,
                ]);

                foreach ($links as $link) {
                    $submission->links()->create($link);
                }
                foreach ($uploads as $index => $upload) {
                    $createdAttachments[] = $content->storeUpload(
                        $upload, $uploadMeta[$index], $enrollment->organization_id,
                        $request->user()->id, submissionId: $submission->id,
                    );
                }
                foreach ($draftAttachments as $draftAttachment) {
                    $draftAttachment->update(['submission_id' => $submission->id, 'draft_id' => null]);
                }

                // Submitting consumes the draft: unlisted draft files
                // are discarded with it, listed ones were attached above.
                $draft = SubmissionDraft::query()
                    ->where('enrollment_id', $enrollment->id)
                    ->where('assignment_id', $assignment->id)
                    ->first();
                if ($draft) {
                    foreach ($draft->attachments as $leftover) {
                        $discardedDraftFiles[] = $leftover;
                        $leftover->delete();
                    }
                    $draft->delete();
                }

                return $submission;
            });
        } catch (\Throwable $exception) {
            foreach ($createdAttachments as $createdAttachment) {
                $content->deleteStoredFile($createdAttachment);
            }
            throw $exception;
        }
        foreach ($discardedDraftFiles as $discarded) {
            $content->deleteStoredFile($discarded);
        }

        return response()->json([
            'submission' => $submission->fresh()->load('attachments', 'links'),
            'progress' => $progress->summary($enrollment),
        ], 201);
    }

    /**
     * Global grading queue: one row per current submission across every
     * course the instructor teaches in the acting organization.
     * Organization admins may view the whole organization's queue
     * (can_grade=false); reviewing stays instructor-only.
     * Tabs: pending (submitted) / approved / revision_requested / all.
     * Each row carries the assignment instructions and the full attempt
     * history (every version with its reviews) for that learner.
     */
    public function instructorQueue(Request $request, ActingContext $contexts): JsonResponse
    {
        [$organizationId, $role] = $this->instructorReadContext($request, $contexts);
        $filters = $request->validate([
            'status' => ['nullable', 'in:pending,approved,revision_requested,all'],
            'course_id' => ['nullable', 'integer'],
            'assignment_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:120'],
        ]);
        $status = $filters['status'] ?? 'pending';

        $base = Submission::query()
            ->where('submissions.organization_id', $organizationId)
            ->when($role === 'instructor', fn ($query) => $query
                ->whereHas('enrollment.cohort.instructors', fn ($inner) => $inner->where('user_id', $request->user()->id)))
            // Current attempt only: no newer version for the same enrollment+assignment.
            ->whereNotExists(function ($query) {
                $query->selectRaw('1')->from('submissions as newer')
                    ->whereColumn('newer.enrollment_id', 'submissions.enrollment_id')
                    ->whereColumn('newer.assignment_id', 'submissions.assignment_id')
                    ->whereColumn('newer.version', '>', 'submissions.version');
            });

        $counts = [
            'pending' => (clone $base)->where('submissions.status', 'submitted')->count(),
            'approved' => (clone $base)->where('submissions.status', 'approved')->count(),
            'revision_requested' => (clone $base)->where('submissions.status', 'revision_requested')->count(),
            'all' => (clone $base)->count(),
        ];

        $query = clone $base;
        if ($status !== 'all') {
            $query->where('submissions.status', $status === 'pending' ? 'submitted' : $status);
        }
        if (! empty($filters['course_id'])) {
            $query->whereHas('enrollment.cohort', fn ($q) => $q->where('learning_path_id', $filters['course_id']));
        }
        if (! empty($filters['assignment_id'])) {
            $query->where('submissions.assignment_id', $filters['assignment_id']);
        }
        if (! empty($filters['search'])) {
            $term = '%'.$filters['search'].'%';
            $query->whereHas('user', fn ($q) => $q->where('name', 'like', $term)->orWhere('email', 'like', $term));
        }

        $submissions = $query
            ->with([
                // Submission rows carry is_late/applied_due_at columns.
                'assignment:id,title,instructions,path_module_id,status,due_at,late_policy,required,max_attempts,submission_modes,allowed_file_types,max_file_size_mb,max_files',
                'assignment.module:id,title,learning_path_id',
                'assignment.module.learningPath:id,title',
                'user:id,name,email',
                'enrollment.cohort:id,name,learning_path_id',
                'enrollment.cohort.learningPath:id,title',
                'reviews.instructor:id,name',
                'attachments',
                'links',
            ])
            ->orderBy('submissions.submitted_at')
            ->orderBy('submissions.id')
            ->get();

        foreach ($submissions as $queueSubmission) {
            if ($queueSubmission->assignment) {
                $this->normalizeAssignmentConfig($queueSubmission->assignment);
            }
        }

        // Full attempt history per row: every version for the same
        // enrollment+assignment, oldest first, each with its reviews,
        // attachments and links (the current attempt is included).
        $history = Submission::query()
            ->where('organization_id', $organizationId)
            ->whereIn('enrollment_id', $submissions->pluck('enrollment_id')->unique())
            ->whereIn('assignment_id', $submissions->pluck('assignment_id')->unique())
            ->with(['reviews.instructor:id,name', 'attachments', 'links'])
            ->orderBy('version')->orderBy('id')
            ->get()
            ->groupBy(fn (Submission $attempt) => $attempt->enrollment_id.':'.$attempt->assignment_id);
        foreach ($submissions as $queueSubmission) {
            $attempts = $history[$queueSubmission->enrollment_id.':'.$queueSubmission->assignment_id] ?? collect();
            $queueSubmission->setAttribute('attempt_history', $attempts->values());
            $queueSubmission->setAttribute('attempts_used', $attempts->count());
            $queueSubmission->setAttribute('can_grade', $role === 'instructor');
        }

        // Filter options scoped to what this instructor teaches;
        // organization admins see every course in the organization.
        $courses = LearningPath::query()
            ->where('organization_id', $organizationId)
            ->when($role === 'instructor', fn ($query) => $query
                ->whereHas('cohorts.instructors', fn ($q) => $q->where('user_id', $request->user()->id)))
            ->with('modules.assignments:id,path_module_id,title')
            ->orderBy('title')
            ->get(['id', 'title']);

        return response()->json([
            'submissions' => $submissions,
            'counts' => $counts,
            'courses' => $courses,
            'can_manage' => $role === 'instructor',
            'acting_role' => $role,
        ]);
    }

    public function reviewSubmission(Request $request, Submission $submission, ActingContext $contexts, LearningProgress $progress): JsonResponse
    {
        $organizationId = $this->instructorOrganizationId($request, $contexts);
        abort_unless($submission->organization_id === $organizationId, 403, 'The submission scope is not available.');
        abort_unless(
            $submission->enrollment->cohort->instructors()->where('user_id', $request->user()->id)->exists(),
            403,
            'The cohort scope is not available.'
        );

        $validated = $request->validate([
            'decision' => ['required', 'in:approved,revision_requested'],
            'feedback' => ['required_if:decision,revision_requested', 'nullable', 'string', 'min:3'],
        ]);
        abort_unless($submission->status === 'submitted', 422, 'This submission is not awaiting review.');
        $isCurrent = ! Submission::where('enrollment_id', $submission->enrollment_id)
            ->where('assignment_id', $submission->assignment_id)
            ->where('version', '>', $submission->version)->exists();
        abort_unless($isCurrent, 422, 'A newer attempt exists; review the current attempt.');

        $review = InstructorReview::create([
            'organization_id' => $submission->organization_id,
            'submission_id' => $submission->id,
            'instructor_user_id' => $request->user()->id,
            'decision' => $validated['decision'],
            'feedback' => $validated['feedback'] ?? null,
        ]);
        $submission->update(['status' => $validated['decision']]);

        if ($validated['decision'] === 'approved') {
            EvidenceItem::updateOrCreate(
                [
                    'user_id' => $submission->user_id,
                    'kind' => 'assignment_approved',
                    'subject_type' => 'assignment',
                    'subject_id' => $submission->assignment_id,
                ],
                [
                    'organization_id' => $submission->organization_id,
                    'title' => 'Assignment approved: '.$submission->assignment->title,
                    'trust_label' => 'confirmed_by_related_party',
                    'status' => 'recorded',
                    'confirmed_by_user_id' => $request->user()->id,
                    'occurred_at' => now(),
                    'metadata' => ['submission_id' => $submission->id, 'enrollment_id' => $submission->enrollment_id],
                ]
            );
        }

        // A revision request grants the learner one extra attempt beyond
        // max_attempts; the grant itself is derived by counting these
        // reviews (Assignment::revisionGrantsFor) and recorded here.
        AuditLog::record($request->user(), $contexts->current($request), 'learning.submission_reviewed', 'submission', $submission->id, [
            'decision' => $validated['decision'],
            'extra_attempt_granted' => $validated['decision'] === 'revision_requested',
            'enrollment_id' => $submission->enrollment_id,
            'assignment_id' => $submission->assignment_id,
        ]);

        return response()->json([
            'review' => $review,
            'submission' => $submission->fresh()->load('attachments', 'links'),
            'progress' => $progress->refreshCompletion($submission->enrollment),
        ]);
    }

    private function enrollmentPayload(Enrollment $enrollment, LearningProgress $progress): array
    {
        $payload = $enrollment->toArray();
        $payload = $this->filterAndEnrichAssignments($payload, $enrollment);
        // Taskbar learner list: names only, active enrollments of the cohort.
        $payload['cohort_learners'] = Enrollment::query()
            ->where('cohort_id', $enrollment->cohort_id)
            ->where('status', 'active')
            ->with('user:id,name')
            ->get()
            ->map(fn (Enrollment $peer) => [
                'id' => $peer->user_id,
                'enrollment_id' => $peer->id,
                'name' => $peer->user?->name,
            ])
            ->sortBy('name')
            ->values();
        $payload['progress'] = $progress->summary($enrollment);
        $payload['completed_lesson_ids'] = $enrollment->lessonProgress()->where('status', 'completed')->pluck('lesson_id');
        $completed = collect($payload['completed_lesson_ids']);
        $seenIncomplete = false;
        $payload['locked_lesson_ids'] = $this->orderedLessons($enrollment)->filter(function ($lesson) use ($completed, &$seenIncomplete) {
            if ($completed->contains($lesson->id)) return false;
            if ($seenIncomplete) return true;
            $seenIncomplete = true; // first incomplete lesson is the current, unlocked one
            return false;
        })->pluck('id')->values();
        $payload['submissions'] = $enrollment->submissions()
            ->with('reviews.instructor:id,name', 'attachments', 'links')
            ->orderByDesc('version')
            ->get();
        // Learner drafts (autosaved, never attempts) with their files,
        // so the workspace can restore them per assignment.
        $payload['drafts'] = $enrollment->drafts()
            ->with('attachments')
            ->orderBy('assignment_id')
            ->get();

        return $payload;
    }

    /**
     * Learners only ever see published assignments. Each one carries the
     * deadline applying to this enrollment's cohort (override ?? default),
     * attempts used/left (left is null when unlimited and includes
     * revision grants), late policy, required flag and status.
     */
    private function filterAndEnrichAssignments(array $payload, Enrollment $enrollment): array
    {
        $modules = $payload['cohort']['learning_path']['modules'] ?? null;
        if (! is_array($modules)) {
            return $payload;
        }

        $assignmentIds = collect($modules)
            ->flatMap(fn ($module) => collect($module['assignments'] ?? [])->pluck('id'))
            ->all();
        $overrides = CohortAssignmentDeadline::query()
            ->where('cohort_id', $enrollment->cohort_id)
            ->whereIn('assignment_id', $assignmentIds)
            ->pluck('due_at', 'assignment_id');
        $attemptsUsed = $enrollment->submissions()
            ->whereIn('assignment_id', $assignmentIds)
            ->selectRaw('assignment_id, count(*) as total')
            ->groupBy('assignment_id')
            ->pluck('total', 'assignment_id');
        // One granted attempt per revision_requested review (see
        // Assignment::revisionGrantsFor).
        $grants = InstructorReview::query()
            ->where('decision', 'revision_requested')
            ->whereHas('submission', fn ($q) => $q
                ->where('enrollment_id', $enrollment->id)
                ->whereIn('assignment_id', $assignmentIds))
            ->with('submission:id,assignment_id')
            ->get()
            ->groupBy(fn (InstructorReview $review) => $review->submission->assignment_id)
            ->map->count();

        $configByAssignment = Assignment::query()
            ->whereIn('id', $assignmentIds)
            ->get()
            ->mapWithKeys(fn (Assignment $model) => [$model->id => $model->submissionConfig()]);

        foreach ($modules as $index => $module) {
            $modules[$index]['assignments'] = collect($module['assignments'] ?? [])
                ->filter(fn ($assignment) => ($assignment['status'] ?? 'published') === 'published')
                ->map(function ($assignment) use ($overrides, $attemptsUsed, $grants, $configByAssignment) {
                    $assignment = array_merge($assignment, $configByAssignment[$assignment['id']] ?? []);
                    $used = (int) ($attemptsUsed[$assignment['id']] ?? 0);
                    $maxAttempts = $assignment['max_attempts'] ?? null;
                    $assignment['applied_due_at'] = isset($overrides[$assignment['id']])
                        ? \Illuminate\Support\Carbon::parse($overrides[$assignment['id']])->toJSON()
                        : ($assignment['due_at'] ?? null);
                    $assignment['attempts_used'] = $used;
                    $assignment['attempts_left'] = $maxAttempts === null
                        ? null
                        : max(0, (int) $maxAttempts + (int) ($grants[$assignment['id']] ?? 0) - $used);
                    $assignment['late_policy'] = $assignment['late_policy'] ?? 'allow_late';
                    $assignment['required'] = (bool) ($assignment['required'] ?? true);
                    $assignment['status'] = $assignment['status'] ?? 'published';

                    return $assignment;
                })
                ->values()
                ->all();
        }
        $payload['cohort']['learning_path']['modules'] = $modules;

        return $payload;
    }

    /** Fill A2 config defaults/effective cap on an assignment model payload. */
    private function normalizeAssignmentConfig(Assignment $assignment): void
    {
        foreach ($assignment->submissionConfig() as $key => $value) {
            $assignment->setAttribute($key, $value);
        }
    }

    private function orderedLessons(Enrollment $enrollment)
    {
        return $enrollment->cohort->learningPath->modules()->with('lessons')->get()->flatMap->lessons;
    }

    private function authorizeEnrollmentOwner(Request $request, Enrollment $enrollment): void
    {
        abort_unless($enrollment->user_id === $request->user()->id, 403, 'The enrollment scope is not available.');
    }

    private function authorizeEnrollmentRead(Request $request, Enrollment $enrollment, ActingContext $contexts): void
    {
        $user = $request->user();
        if ($enrollment->user_id === $user->id) {
            return;
        }
        $context = $contexts->current($request);
        $isPlatform = ($context['type'] ?? null) === 'platform' && $user->isPlatformAdmin();
        $isCohortInstructor = ($context['type'] ?? null) === 'organization'
            && (int) ($context['organization_id'] ?? 0) === $enrollment->organization_id
            && ($context['membership_role'] ?? null) === 'instructor'
            && $enrollment->cohort->instructors()->where('user_id', $user->id)->exists();
        abort_unless($isPlatform || $isCohortInstructor, 403, 'The enrollment scope is not available.');
    }

    private function lessonBelongsToEnrollment(Enrollment $enrollment, Lesson $lesson): bool
    {
        return $lesson->organization_id === $enrollment->organization_id
            && $lesson->module?->learning_path_id === $enrollment->cohort->learning_path_id;
    }

    /**
     * Queue reads allow instructor or organization_admin acting context
     * of the organization (admins view-only); writes use
     * instructorOrganizationId below.
     *
     * @return array{0: int, 1: string} organization id and membership role
     */
    private function instructorReadContext(Request $request, ActingContext $contexts): array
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

    /** Instructor actions require the matching organization acting context. */
    private function instructorOrganizationId(Request $request, ActingContext $contexts): int
    {
        $context = $contexts->current($request);
        $organizationId = (int) ($context['organization_id'] ?? 0);
        $allowed = ($context['type'] ?? null) === 'organization'
            && ($context['membership_role'] ?? null) === 'instructor'
            && $organizationId > 0
            && $request->user()->organizationMemberships()
                ->where('organization_id', $organizationId)
                ->where('membership_role', 'instructor')
                ->where('status', 'active')
                ->exists();
        abort_unless($allowed, 403, 'The instructor organization context is required.');

        return $organizationId;
    }
}
