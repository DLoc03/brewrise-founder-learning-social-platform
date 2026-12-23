<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class UserProfile extends Model
{
    public const VISIBILITIES = ['public', 'members', 'private'];
    protected $fillable = ['user_id', 'headline', 'introduction', 'avatar_path', 'cover_path', 'section_visibility', 'visibility'];
    protected function casts(): array { return ['section_visibility' => 'array']; }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
