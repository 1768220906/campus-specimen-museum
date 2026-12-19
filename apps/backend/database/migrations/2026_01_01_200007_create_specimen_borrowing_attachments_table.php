<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('specimen_borrowing_attachments', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('borrowing_id')
                ->constrained('specimen_borrowings')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->string('file_path', 500);
            $table->string('original_name', 255);
            $table->string('mime_type', 100);
            $table->bigInteger('file_size_bytes');
            $table->timestampTz('uploaded_at')->useCurrent();

            $table->index(['borrowing_id', 'uploaded_at'], 'idx_borrowing_attachments_borrowing_time');
        });

        DB::statement("ALTER TABLE specimen_borrowing_attachments ADD CONSTRAINT chk_borrowing_attachments_file_path_not_blank CHECK (char_length(btrim(file_path)) > 0)");
        DB::statement("ALTER TABLE specimen_borrowing_attachments ADD CONSTRAINT chk_borrowing_attachments_original_name_not_blank CHECK (char_length(btrim(original_name)) > 0)");
        DB::statement("ALTER TABLE specimen_borrowing_attachments ADD CONSTRAINT chk_borrowing_attachments_mime_type CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png'))");
        DB::statement("ALTER TABLE specimen_borrowing_attachments ADD CONSTRAINT chk_borrowing_attachments_file_size CHECK (file_size_bytes BETWEEN 1 AND 10485760)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_borrowing_attachments');
    }
};
