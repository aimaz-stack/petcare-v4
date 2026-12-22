<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('medicamentos', function (Blueprint $table) {
            $table->foreignId('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unique(['usuario_id', 'nombre', 'formato']);
        });
        Schema::create('tratamientos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->foreignId('medicamento_id')->nullable()->constrained('medicamentos')->restrictOnDelete();
            $table->foreignId('creado_por_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('nombre', 150);
            $table->string('tipo', 15);
            $table->string('estado', 15)->default('en_curso');
            $table->bigInteger('saldo_miles')->nullable();
            $table->unsignedSmallInteger('dias_antelacion_aviso')->nullable();
            $table->timestampsTz();
            $table->index(['animal_id', 'estado']);
        });
        Schema::create('pautas_tratamiento', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tratamiento_id')->constrained('tratamientos')->cascadeOnDelete();
            $table->unsignedInteger('numero_version');
            $table->date('fecha_inicio');
            $table->date('fecha_fin')->nullable();
            $table->timestampTz('vigor_desde_en');
            $table->timestampTz('vigor_hasta_en')->nullable();
            $table->string('zona_horaria', 64);
            $table->jsonb('datos');
            $table->unique(['tratamiento_id', 'numero_version']);
        });
        Schema::create('resoluciones_dosis', function (Blueprint $table) {
            $table->id();
            $table->foreignId('version_tratamiento_id')->constrained('pautas_tratamiento')->cascadeOnDelete();
            $table->foreignId('registrado_por_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('fecha_hora_programada');
            $table->timestampTz('fecha_hora_real')->nullable();
            $table->string('estado', 15);
            $table->bigInteger('consumo_miles')->nullable();
            $table->jsonb('datos');
            $table->unique(['version_tratamiento_id', 'fecha_hora_programada']);
        });
        Schema::create('movimientos_stock', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tratamiento_id')->constrained('tratamientos')->cascadeOnDelete();
            $table->foreignId('resolucion_id')->nullable()->constrained('resoluciones_dosis')->nullOnDelete();
            $table->bigInteger('cantidad_miles');
            $table->string('motivo', 100);
            $table->string('autor', 100);
            $table->timestampTz('fecha');
            $table->index(['tratamiento_id', 'id']);
        });
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE tratamientos ADD CONSTRAINT tratamientos_saldo_no_negativo CHECK (saldo_miles >= 0)');
        }
    }

    public function down(): void
    {
        foreach (['movimientos_stock', 'resoluciones_dosis', 'pautas_tratamiento', 'tratamientos'] as $tabla) {
            Schema::dropIfExists($tabla);
        }
        Schema::table('medicamentos', function (Blueprint $table) {
            $table->dropUnique(['usuario_id', 'nombre', 'formato']);
            $table->dropConstrainedForeignId('usuario_id');
        });
    }
};
