<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class SubmissionDraft extends Model
{
    protected $fillable = [
        'organization_id', 'enrollment_id', 'assignment_id', 'user_id',
        'content', 'content_format', 'content_blocks', 'links', 'version',
    ];

    protected $attributes = ['content_format' => 'plain', 'version' => 1];

    protected function casts(): array
    {
        return [
            'content_blocks' => 'array',
            'links' => 'array',
            'version' => 'integer',
        ];
    }

    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function enrollment(): BelongsTo { return $this->belongsTo(Enrollment::class); }
    public function assignment(): BelongsTo { return $this->belongsTo(Assignment::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function attachments(): HasMany { return $this->hasMany(SubmissionAttachment::class, 'draft_id')->orderBy('id'); }
}
