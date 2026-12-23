<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class ExternalCredential extends Model
{
    protected $fillable = ['user_id', 'title', 'issuer', 'trust_label', 'issued_on'];
    protected function casts(): array { return ['issued_on' => 'date:Y-m-d']; }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}
