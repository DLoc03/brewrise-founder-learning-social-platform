<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class SubmissionAttachment extends Model
{
    protected $fillable = [
        'submission_id', 'draft_id', 'organization_id', 'user_id',
        'original_name', 'stored_name', 'path', 'mime', 'extension',
        'size', 'sha256', 'scan_status',
    ];

    /** Storage internals never leave the API; downloads go by id. */
    protected $hidden = ['path', 'stored_name'];

    protected $attributes = ['scan_status' => 'not_scanned'];

    protected function casts(): array
    {
        return ['size' => 'integer'];
    }

    public function submission(): BelongsTo { return $this->belongsTo(Submission::class); }
    public function draft(): BelongsTo { return $this->belongsTo(SubmissionDraft::class, 'draft_id'); }
    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
