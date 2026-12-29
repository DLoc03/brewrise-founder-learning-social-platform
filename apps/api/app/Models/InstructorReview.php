<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class InstructorReview extends Model
{
    protected $fillable = [
        'organization_id', 'submission_id', 'instructor_user_id', 'decision', 'feedback',
        // A3: score plus the grading configuration snapshot it was judged
        // against, so later assignment edits never rewrite this result.
        'score', 'max_score_snapshot', 'passing_score_snapshot',
        'rubric_snapshot', 'rubric_scores',
        'override_reason', 'regrade_reason', 'is_regrade', 'review_version',
        'idempotency_key',
    ];

    protected $attributes = ['is_regrade' => false, 'review_version' => 1];

    protected function casts(): array
    {
        return [
            'score' => 'float',
            'max_score_snapshot' => 'float',
            'passing_score_snapshot' => 'float',
            'rubric_snapshot' => 'array',
            'rubric_scores' => 'array',
            'is_regrade' => 'boolean',
            'review_version' => 'integer',
        ];
    }

    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function submission(): BelongsTo { return $this->belongsTo(Submission::class); }
    public function instructor(): BelongsTo { return $this->belongsTo(User::class, 'instructor_user_id'); }
}
