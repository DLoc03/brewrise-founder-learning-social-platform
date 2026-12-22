<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class LessonProgress extends Model
{
    protected $fillable = ['organization_id','enrollment_id','lesson_id','user_id','status','completed_at'];
    protected function casts(): array { return ['completed_at' => 'datetime']; }
    public function enrollment(): BelongsTo { return $this->belongsTo(Enrollment::class); }
    public function lesson(): BelongsTo { return $this->belongsTo(Lesson::class); }
}
