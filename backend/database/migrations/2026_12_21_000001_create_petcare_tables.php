<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('telefono_emergencia', 25)->nullable();
        });

        Schema::create('especies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('usuario_id')->nullable()->constrained('users')->restrictOnDelete();
            $table->string('nombre', 100);
            $table->string('codigo', 100)->unique();
        });

        Schema::create('razas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('usuario_id')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignId('especie_id')->constrained('especies')->restrictOnDelete();
            $table->string('nombre', 100);
            $table->unique(['id', 'especie_id']);
            $table->unique(['usuario_id', 'especie_id', 'nombre']);
        });

        Schema::create('medicamentos', function (Blueprint $table) {
            $table->id();
            $table->string('nombre', 100);
            $table->string('principio_activo', 100)->nullable();
            $table->string('formato', 30);
            $table->decimal('unidades_por_envase', 9, 3)->nullable();
        });

        Schema::create('animales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('propietario_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('especie_id')->constrained('especies')->restrictOnDelete();
            $table->foreignId('raza_id')->nullable();
            $table->foreign(['raza_id', 'especie_id'])->references(['id', 'especie_id'])->on('razas')->restrictOnDelete();
            $table->string('nombre', 30);
            $table->string('otra_especie', 80)->nullable();
            $table->string('sexo', 16)->nullable();
            $table->unsignedSmallInteger('anio_nacimiento')->nullable();
            $table->unsignedSmallInteger('mes_nacimiento')->nullable();
            $table->unsignedSmallInteger('dia_nacimiento')->nullable();
            $table->decimal('peso_actual_kg', 7, 3)->nullable();
            $table->string('esterilizacion', 16);
            $table->string('microchip', 30)->nullable();
            $table->string('color_caracteristicas', 150)->nullable();
            $table->string('observaciones', 1000)->nullable();
            $table->string('condiciones_cronicas', 500)->nullable();
            $table->string('clinica_habitual', 150)->nullable();
            $table->string('telefono_clinica', 25)->nullable();
            $table->string('fotografia_ruta')->nullable();
            $table->timestampsTz();
            $table->softDeletesTz();
            $table->index(['propietario_id', 'deleted_at']);
        });

        Schema::create('registros_sanitarios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->foreignId('creado_por_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('clase', 25);
            $table->string('titulo', 500);
            $table->date('fecha')->nullable();
            $table->jsonb('datos');
            $table->timestampTz('prevision_atendida_en')->nullable();
            $table->timestampsTz();
            $table->softDeletesTz();
            $table->index(['animal_id', 'clase', 'fecha']);
        });

        Schema::create('auditorias', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->string('entidad_tipo', 30);
            $table->unsignedBigInteger('entidad_id');
            $table->string('accion', 30);
            $table->string('autor', 100);
            $table->text('motivo')->nullable();
            $table->jsonb('valores_anteriores')->nullable();
            $table->jsonb('valores_nuevos')->nullable();
            $table->timestampTz('ocurrido_en');
            $table->index(['animal_id', 'id']);
        });
    }

    public function down(): void
    {
        foreach (['auditorias', 'registros_sanitarios', 'animales', 'medicamentos', 'razas', 'especies'] as $tabla) {
            Schema::dropIfExists($tabla);
        }
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('telefono_emergencia');
        });
    }
};
