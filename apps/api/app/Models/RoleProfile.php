<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class RoleProfile extends Model
{
    public const ROLES = ['learner', 'mentor', 'instructor', 'investor'];
    protected $fillable = ['user_id', 'role', 'status', 'verification_status', 'current_gate'];
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
