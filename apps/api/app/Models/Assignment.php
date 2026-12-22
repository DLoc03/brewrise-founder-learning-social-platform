<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Assignment extends Model
{
    protected $fillable = ['organization_id','path_module_id','lesson_id','title','instructions','sort_order','required'];
    protected function casts(): array { return ['required' => 'boolean']; }
    public function module(): BelongsTo { return $this->belongsTo(PathModule::class, 'path_module_id'); }
    public function submissions(): HasMany { return $this->hasMany(Submission::class); }
}
