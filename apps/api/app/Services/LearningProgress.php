<?php

namespace App\Services;

use App\Models\Enrollment;
use App\Models\EvidenceItem;

class LearningProgress
{
    /** Progress summary with the most important missing condition first. */
    public function summary(Enrollment $enrollment): array
    {
        $path = $enrollment->cohort->learningPath()->with('modules.lessons', 'modules.assignments')->first();
        $lessons = $path->modules->flatMap->lessons;
        // Only published + required assignments gate completion: optional
        // assignments never block, and draft/archived ones are not open
        // for submission so they must not block either.
        $assignments = $path->modules->flatMap->assignments
            ->where('required', true)
            ->where('status', 'published');
        $completedLessonIds = $enrollment->lessonProgress()->where('status', 'completed')->pluck('lesson_id');
        // Approved means the learner's latest attempt for the assignment
        // is approved; a regrade of that attempt to revision_requested
        // therefore drops current progress (completion itself, below,
        // is never revoked).
        $approvedAssignmentIds = $enrollment->submissions()
            ->orderBy('version')->orderBy('id')
            ->get(['assignment_id', 'status', 'version'])
            ->groupBy('assignment_id')->map->last()
            ->where('status', 'approved')->pluck('assignment_id')->unique();

        $total = $lessons->count() + $assignments->count();
        $done = $lessons->whereIn('id', $completedLessonIds)->count()
            + $assignments->whereIn('id', $approvedAssignmentIds)->count();

        $nextMissing = null;
        foreach ($path->modules as $module) {
            foreach ($module->lessons as $lesson) {
                if (! $completedLessonIds->contains($lesson->id)) {
                    $nextMissing = ['kind' => 'lesson', 'id' => $lesson->id, 'title' => $lesson->title, 'module_title' => $module->title];
                    break 2;
                }
            }
            foreach ($module->assignments->where('required', true)->where('status', 'published') as $assignment) {
                if (! $approvedAssignmentIds->contains($assignment->id)) {
                    $latest = $enrollment->submissions()->where('assignment_id', $assignment->id)->orderByDesc('version')->first();
                    $nextMissing = [
                        'kind' => 'assignment',
                        'id' => $assignment->id,
                        'title' => $assignment->title,
                        'module_title' => $module->title,
                        'submission_status' => $latest?->status,
                    ];
                    break 2;
                }
            }
        }

        $percent = $total > 0 ? (int) round($done * 100 / $total) : 0;
        $currentCompleted = $total > 0 && $done === $total;
        // Completion integrity: a completed enrollment stays completed
        // even when the curriculum grows afterwards (new required
        // assignment, optional -> required, archived -> reopened) or a
        // regrade drops an approval. Course completion (the historical
        // achievement) is reported separately from current curriculum
        // progress so the UI never shows a bare "completed - 92%".
        $enrollmentCompleted = $enrollment->status === 'completed';
        $completionPreserved = $enrollmentCompleted && $percent < 100;

        return [
            'lessons_total' => $lessons->count(),
            'lessons_completed' => $lessons->whereIn('id', $completedLessonIds)->count(),
            'assignments_total' => $assignments->count(),
            'assignments_approved' => $assignments->whereIn('id', $approvedAssignmentIds)->count(),
            'percent' => $percent,
            'current_percent' => $percent,
            'done' => $done,
            'total' => $total,
            'next_missing' => $nextMissing,
            'completed' => $enrollmentCompleted || $currentCompleted,
            'current_completed' => $currentCompleted,
            'status' => $enrollment->status,
            'enrollment_status' => $enrollment->status,
            'completed_at' => $enrollment->completed_at?->toJSON(),
            'completed_percent' => $enrollmentCompleted ? 100 : null,
            'completion_preserved' => $completionPreserved,
            'new_required_count' => $completionPreserved ? max(0, $total - $done) : 0,
        ];
    }

    /** Mark enrollment complete and record foundation evidence for later gate evaluation. */
    public function refreshCompletion(Enrollment $enrollment): array
    {
        $summary = $this->summary($enrollment);

        if ($summary['completed'] && $enrollment->status !== 'completed') {
            $enrollment->update(['status' => 'completed', 'completed_at' => now()]);
            EvidenceItem::updateOrCreate(
                [
                    'user_id' => $enrollment->user_id,
                    'kind' => 'learning_path_completed',
                    'subject_type' => 'enrollment',
                    'subject_id' => $enrollment->id,
                ],
                [
                    'organization_id' => $enrollment->organization_id,
                    'title' => 'Learning path completed: '.$enrollment->cohort->learningPath->title,
                    'trust_label' => 'system_recorded',
                    'status' => 'recorded',
                    'occurred_at' => now(),
                    'metadata' => ['learning_path_id' => $enrollment->cohort->learning_path_id, 'cohort_id' => $enrollment->cohort_id],
                ]
            );
            app(BadgeAwarder::class)->backfill();
            // Recompute so completed_at/status in the payload reflect
            // the completion just recorded.
            $summary = $this->summary($enrollment->fresh());
        }

        return $summary;
    }
}
