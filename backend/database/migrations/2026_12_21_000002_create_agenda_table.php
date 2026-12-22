<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agenda', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->string('tipo', 10);
            $table->string('titulo', 150);
            $table->timestampTz('instante');
            $table->string('estado', 25);
            $table->text('descripcion')->nullable();
            $table->string('lugar', 200)->nullable();
            $table->foreignId('responsable_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('realizado_por_ayudante_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('realizado_en')->nullable();
            $table->foreignId('consulta_veterinaria_id')->nullable()->constrained('registros_sanitarios')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['animal_id', 'instante']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agenda');
    }
};
