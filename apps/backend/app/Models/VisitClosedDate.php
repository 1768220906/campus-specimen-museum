<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class VisitClosedDate extends Model
{
    use SoftDeletes;

    protected $table = 'visit_closed_dates';

    protected $fillable = [
        'closed_date',
        'reason',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'closed_date' => 'date',
        ];
    }
}
