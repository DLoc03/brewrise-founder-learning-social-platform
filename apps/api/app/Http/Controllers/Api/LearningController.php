<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Cohort;
use App\Models\Enrollment;
use App\Models\EvidenceItem;
use App\Models\InstructorReview;
use App\Models\LearningPath;
use App\Models\Lesson;
use App\Models\Submission;
use App\Services\ActingContext;
use App\Services\LearningProgress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
            'modules.assignments',
            'cohorts.instructors.user:id,name',
        ]);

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

        $enrollment->lessonProgress()->updateOrCreate(
            ['lesson_id' => $lesson->id],
            ['organization_id' => $enrollment->organization_id, 'user_id' => $request->user()->id, 'status' => 'completed', 'completed_at' => now()]
        );

        return response()->json(['progress' => $progress->refreshCompletion($enrollment)]);
    }

    public function submitAssignment(Request $request, Enrollment $enrollment, Assignment $assignment, LearningProgress $progress): JsonResponse
    {
        $this->authorizeEnrollmentOwner($request, $enrollment);
        abort_unless($assignment->organization_id === $enrollment->organization_id
            && $assignment->module?->learning_path_id === $enrollment->cohort->learning_path_id,
            403, 'The assignment scope is not available.');

        $validated = $request->validate(['content' => ['required', 'string', 'min:10']]);
        $version = (int) $enrollment->submissions()->where('assignment_id', $assignment->id)->max('version') + 1;

        $submission = $enrollment->submissions()->create([
            'organization_id' => $enrollment->organization_id,
            'assignment_id' => $assignment->id,
            'user_id' => $request->user()->id,
            'version' => $version,
            'content' => $validated['content'],
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        return response()->json([
            'submission' => $submission,
            'progress' => $progress->summary($enrollment),
        ], 201);
    }

    public function instructorQueue(Request $request, ActingContext $contexts): JsonResponse
    {
        $organizationId = $this->instructorOrganizationId($request, $contexts);

        $submissions = Submission::query()
            ->where('organization_id', $organizationId)
            ->where('status', 'submitted')
            ->whereHas('enrollment.cohort.instructors', fn ($query) => $query->where('user_id', $request->user()->id))
            ->with('assignment:id,title', 'user:id,name,email', 'enrollment.cohort:id,name,learning_path_id')
            ->orderBy('submitted_at')
            ->get();

        return response()->json(['submissions' => $submissions]);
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
            'feedback' => ['nullable', 'string'],
        ]);
        abort_if($validated['decision'] === 'revision_requested' && empty($validated['feedback']), 422, 'Feedback is required when requesting revision.');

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

        AuditLog::record($request->user(), $contexts->current($request), 'learning.submission_reviewed', 'submission', $submission->id, ['decision' => $validated['decision']]);

        return response()->json([
            'review' => $review,
            'submission' => $submission->fresh(),
            'progress' => $progress->refreshCompletion($submission->enrollment),
        ]);
    }

    private function enrollmentPayload(Enrollment $enrollment, LearningProgress $progress): array
    {
        $payload = $enrollment->toArray();
        $payload['progress'] = $progress->summary($enrollment);
        $payload['completed_lesson_ids'] = $enrollment->lessonProgress()->where('status', 'completed')->pluck('lesson_id');
        $payload['submissions'] = $enrollment->submissions()
            ->with('reviews.instructor:id,name')
            ->orderByDesc('version')
            ->get();

        return $payload;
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
