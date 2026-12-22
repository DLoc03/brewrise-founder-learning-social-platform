<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class ProjectFeedback extends Model {
    protected $fillable = ['project_id','author_user_id','author_role','kind','body','status','resolved_by_user_id','resolved_at'];
    protected function casts(): array { return ['resolved_at'=>'datetime']; }
    public function project(): BelongsTo { return $this->belongsTo(Project::class); }
    public function author(): BelongsTo { return $this->belongsTo(User::class,'author_user_id'); }
}
