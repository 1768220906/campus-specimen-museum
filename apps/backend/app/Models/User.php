<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory;

    protected $table = 'users';

    protected $fillable = [
        'openid',
        'unionid',
        'avatar_url',
        'nickname',
        'real_name',
        'identity_type',
        'student_staff_no',
        'college',
        'phone',
        'status',
        'last_login_at',
    ];

    protected $hidden = [
        'openid',
        'unionid',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'last_login_at' => 'datetime',
        ];
    }

    public function specimenFavorites(): HasMany
    {
        return $this->hasMany(SpecimenFavorite::class);
    }

    public function specimenBrowseHistories(): HasMany
    {
        return $this->hasMany(SpecimenBrowseHistory::class);
    }

    public function specimenBorrowings(): HasMany
    {
        return $this->hasMany(SpecimenBorrowing::class);
    }

    public function visitReservations(): HasMany
    {
        return $this->hasMany(VisitReservation::class);
    }

    public function scienceArticleFavorites(): HasMany
    {
        return $this->hasMany(ScienceArticleFavorite::class);
    }

    public function scienceArticleBrowseHistories(): HasMany
    {
        return $this->hasMany(ScienceArticleBrowseHistory::class);
    }

    public function activityRegistrations(): HasMany
    {
        return $this->hasMany(ActivityRegistration::class);
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class);
    }
}
