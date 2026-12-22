<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Lesson extends Model
{
    protected $fillable = ['organization_id','path_module_id','title','content','sort_order','status'];
    public function module(): BelongsTo { return $this->belongsTo(PathModule::class, 'path_module_id'); }
}
