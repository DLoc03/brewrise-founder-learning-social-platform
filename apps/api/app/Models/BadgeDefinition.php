<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
class BadgeDefinition extends Model
{
    protected $fillable = ['code', 'title', 'description'];
    public function awards(): HasMany { return $this->hasMany(BadgeAward::class); }
}
