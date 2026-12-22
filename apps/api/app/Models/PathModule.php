<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class PathModule extends Model
{
    protected $fillable = ['organization_id','learning_path_id','title','summary','sort_order'];
    public function learningPath(): BelongsTo { return $this->belongsTo(LearningPath::class); }
    public function lessons(): HasMany { return $this->hasMany(Lesson::class)->orderBy('sort_order'); }
    public function assignments(): HasMany { return $this->hasMany(Assignment::class)->orderBy('sort_order'); }
}
