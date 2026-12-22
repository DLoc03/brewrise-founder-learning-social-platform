<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class GateCriterion extends Model {
    protected $fillable = ['gate_definition_id','key','title','sort_order'];
    public function gateDefinition(): BelongsTo { return $this->belongsTo(GateDefinition::class); }
}
