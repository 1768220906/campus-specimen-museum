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
        Schema::create('system_settings', function (Blueprint $table) {
            $table->smallInteger('id')->default(1)->primary();
            $table->string('museum_name', 150);
            $table->text('museum_intro');
            $table->string('opening_hours', 255);
            $table->string('closed_day_note', 255)->nullable();
            $table->string('address', 255);
            $table->string('contact_phone', 30);
            $table->smallInteger('advance_booking_days')->default(14);
            $table->smallInteger('max_reservation_people')->default(15);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
        });

        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_single_row CHECK (id = 1)");
        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_museum_name_not_blank CHECK (char_length(btrim(museum_name)) > 0)");
        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_opening_hours_not_blank CHECK (char_length(btrim(opening_hours)) > 0)");
        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_address_not_blank CHECK (char_length(btrim(address)) > 0)");
        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_contact_phone_not_blank CHECK (char_length(btrim(contact_phone)) > 0)");
        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_advance_booking_days_positive CHECK (advance_booking_days > 0)");
        DB::statement("ALTER TABLE system_settings ADD CONSTRAINT chk_system_settings_max_reservation_people_positive CHECK (max_reservation_people > 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('system_settings');
    }
};
