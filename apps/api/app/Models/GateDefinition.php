<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
class GateDefinition extends Model {
    protected $fillable = ['key','name','unlock'];
    public function criteria(): HasMany { return $this->hasMany(GateCriterion::class)->orderBy('sort_order'); }
}
