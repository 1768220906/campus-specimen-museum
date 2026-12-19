<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecimenBorrowingAttachment extends Model
{
    public const CREATED_AT = null;

    public const UPDATED_AT = null;

    protected $table = 'specimen_borrowing_attachments';

    protected $fillable = [
        'borrowing_id',
        'file_path',
        'original_name',
        'mime_type',
        'file_size_bytes',
        'uploaded_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'borrowing_id' => 'integer',
            'file_size_bytes' => 'integer',
            'uploaded_at' => 'datetime',
        ];
    }

    public function borrowing(): BelongsTo
    {
        return $this->belongsTo(SpecimenBorrowing::class, 'borrowing_id');
    }
}
