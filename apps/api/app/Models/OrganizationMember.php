<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class OrganizationMember extends Model
{
    public const ROLES = ['organization_admin', 'instructor', 'learner'];
    protected $fillable = ['organization_id', 'user_id', 'membership_role', 'status'];
    public function organization(): BelongsTo { return $this->belongsTo(Organization::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
