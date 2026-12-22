<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class GateEvaluation extends Model {
    protected $fillable = ['project_id','gate_definition_id','result','criteria_results','evaluated_by_user_id','evaluated_at'];
    protected function casts(): array { return ['criteria_results'=>'array','evaluated_at'=>'datetime']; }
    public function project(): BelongsTo { return $this->belongsTo(Project::class); }
    public function gateDefinition(): BelongsTo { return $this->belongsTo(GateDefinition::class); }
}
