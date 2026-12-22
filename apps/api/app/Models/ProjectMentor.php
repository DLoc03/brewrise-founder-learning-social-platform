<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class ProjectMentor extends Model {
    protected $fillable = ['project_id','mentor_user_id','invited_by_user_id','status','scope'];
    public function project(): BelongsTo { return $this->belongsTo(Project::class); }
    public function mentor(): BelongsTo { return $this->belongsTo(User::class,'mentor_user_id'); }
}
