<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class BadgeAward extends Model
{
    protected $fillable = ['user_id', 'badge_definition_id', 'evidence_item_id', 'trust_label', 'awarded_at'];
    protected function casts(): array { return ['awarded_at' => 'datetime']; }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function definition(): BelongsTo { return $this->belongsTo(BadgeDefinition::class, 'badge_definition_id'); }
    public function evidence(): BelongsTo { return $this->belongsTo(EvidenceItem::class, 'evidence_item_id'); }
}
