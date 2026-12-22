<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Cohort extends Model
{
    protected $fillable = ['organization_id','learning_path_id','name','slug','status','starts_at','ends_at','capacity'];
    protected function casts(): array { return ['starts_at' => 'datetime', 'ends_at' => 'datetime']; }
    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function learningPath(): BelongsTo { return $this->belongsTo(LearningPath::class); }
    public function instructors(): HasMany { return $this->hasMany(CohortInstructor::class); }
    public function enrollments(): HasMany { return $this->hasMany(Enrollment::class); }
}
