<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Enrollment extends Model
{
    protected $fillable = ['organization_id','cohort_id','user_id','status','enrolled_at','completed_at'];
    protected function casts(): array { return ['enrolled_at' => 'datetime', 'completed_at' => 'datetime']; }
    public function cohort(): BelongsTo { return $this->belongsTo(Cohort::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function lessonProgress(): HasMany { return $this->hasMany(LessonProgress::class); }
    public function submissions(): HasMany { return $this->hasMany(Submission::class); }
    public function drafts(): HasMany { return $this->hasMany(SubmissionDraft::class); }
}
