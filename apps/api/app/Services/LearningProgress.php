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
        $approvedAssignmentIds = $enrollment->submissions()->where('status', 'approved')->pluck('assignment_id')->unique();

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

        return [
            'lessons_total' => $lessons->count(),
            'lessons_completed' => $lessons->whereIn('id', $completedLessonIds)->count(),
            'assignments_total' => $assignments->count(),
            'assignments_approved' => $assignments->whereIn('id', $approvedAssignmentIds)->count(),
            'percent' => $total > 0 ? (int) round($done * 100 / $total) : 0,
            'next_missing' => $nextMissing,
            'completed' => $total > 0 && $done === $total,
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
        }

        return $summary;
    }
}
