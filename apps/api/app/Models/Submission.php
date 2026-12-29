<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Submission extends Model
{
    protected $fillable = ['organization_id','enrollment_id','assignment_id','user_id','version','content','content_format','content_blocks','status','submitted_at','applied_due_at','is_late'];
    protected $attributes = ['content_format' => 'plain'];
    protected function casts(): array { return ['submitted_at' => 'datetime', 'applied_due_at' => 'datetime', 'is_late' => 'boolean', 'content_blocks' => 'array', 'version' => 'integer']; }
    public function enrollment(): BelongsTo { return $this->belongsTo(Enrollment::class); }
    public function assignment(): BelongsTo { return $this->belongsTo(Assignment::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function reviews(): HasMany { return $this->hasMany(InstructorReview::class)->orderBy('id'); }
    public function reviewDrafts(): HasMany { return $this->hasMany(InstructorReviewDraft::class); }
    public function attachments(): HasMany { return $this->hasMany(SubmissionAttachment::class)->orderBy('id'); }
    public function links(): HasMany { return $this->hasMany(SubmissionLink::class)->orderBy('sort_order')->orderBy('id'); }
}
