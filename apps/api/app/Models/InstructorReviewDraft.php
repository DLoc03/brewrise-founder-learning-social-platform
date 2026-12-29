<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A3 private grading draft: one per instructor + submission. Never
 * visible to learners, organization admins or other instructors, never
 * changes the submission status, and is deleted when the review is
 * published. Saves use an optimistic-lock version.
 */
class InstructorReviewDraft extends Model
{
    protected $fillable = [
        'organization_id', 'submission_id', 'instructor_user_id',
        'decision', 'feedback', 'score', 'rubric_scores', 'override_reason',
        'version',
    ];

    protected $attributes = ['version' => 1];

    protected function casts(): array
    {
        return [
            'score' => 'float',
            'rubric_scores' => 'array',
            'version' => 'integer',
        ];
    }

    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function submission(): BelongsTo { return $this->belongsTo(Submission::class); }
    public function instructor(): BelongsTo { return $this->belongsTo(User::class, 'instructor_user_id'); }
}
