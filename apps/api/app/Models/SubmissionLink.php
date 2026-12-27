<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class SubmissionLink extends Model
{
    protected $fillable = ['submission_id', 'url', 'title', 'sort_order'];

    protected function casts(): array
    {
        return ['sort_order' => 'integer'];
    }

    public function submission(): BelongsTo { return $this->belongsTo(Submission::class); }
}
