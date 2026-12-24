<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class AuditLog extends Model
{
    protected $fillable = ['actor_user_id', 'acting_context', 'action', 'subject_type', 'subject_id', 'change_summary', 'reason'];
    protected function casts(): array { return ['acting_context' => 'array', 'change_summary' => 'array']; }
    public function actor(): BelongsTo { return $this->belongsTo(User::class, 'actor_user_id'); }
    public static function record(?User $actor, ?array $context, string $action, ?string $subjectType = null, ?int $subjectId = null, ?array $summary = null, ?string $reason = null): self
    {
        return self::create([
            'actor_user_id' => $actor?->id,
            'acting_context' => $context,
            'action' => $action,
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'change_summary' => $summary,
            'reason' => $reason,
        ]);
    }
}
