<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'locale',
        'status',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function profile(): HasOne { return $this->hasOne(UserProfile::class); }
    public function roleProfiles(): HasMany { return $this->hasMany(RoleProfile::class); }
    public function organizationMemberships(): HasMany { return $this->hasMany(OrganizationMember::class); }
    public function platformAdmin(): HasOne { return $this->hasOne(PlatformAdmin::class); }
    public function enrollments(): HasMany { return $this->hasMany(Enrollment::class); }
    public function submissions(): HasMany { return $this->hasMany(Submission::class); }
    public function projectMemberships(): HasMany { return $this->hasMany(ProjectMember::class); }
    public function projectMentorships(): HasMany { return $this->hasMany(ProjectMentor::class, 'mentor_user_id'); }
    public function badgeAwards(): HasMany { return $this->hasMany(BadgeAward::class); }
    public function externalCredentials(): HasMany { return $this->hasMany(ExternalCredential::class); }
    public function evidenceItems(): HasMany { return $this->hasMany(EvidenceItem::class); }
    public function isPlatformAdmin(): bool { return $this->platformAdmin()->where('status', 'active')->exists(); }
}
