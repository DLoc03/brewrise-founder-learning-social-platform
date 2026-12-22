<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Organization extends Model
{
    protected $fillable = ['name', 'slug', 'status', 'description'];
    public function members(): HasMany { return $this->hasMany(OrganizationMember::class); }
}
