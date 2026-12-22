<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class InstructorReview extends Model
{
    protected $fillable = ['organization_id','submission_id','instructor_user_id','decision','feedback'];
    public function submission(): BelongsTo { return $this->belongsTo(Submission::class); }
    public function instructor(): BelongsTo { return $this->belongsTo(User::class, 'instructor_user_id'); }
}
