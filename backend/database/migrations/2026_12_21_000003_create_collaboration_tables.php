<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('colaboraciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->foreignId('usuario_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('eliminado_por_id')->nullable()->constrained('users')->nullOnDelete();
            $table->jsonb('permisos');
            $table->timestampsTz();
            $table->softDeletesTz();
            $table->unique(['animal_id', 'usuario_id']);
            $table->index(['usuario_id', 'deleted_at']);
        });

        Schema::create('invitaciones_mascota', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->foreignId('creado_por_id')->constrained('users')->cascadeOnDelete();
            $table->string('codigo_hash', 64)->unique();
            $table->jsonb('permisos');
            $table->timestampTz('caduca_en');
            $table->timestampTz('usado_en')->nullable();
            $table->timestampTz('cancelado_en')->nullable();
            $table->index(['animal_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invitaciones_mascota');
        Schema::dropIfExists('colaboraciones');
    }
};
