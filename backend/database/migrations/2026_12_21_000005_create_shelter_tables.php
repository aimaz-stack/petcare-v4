<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('espacio', 12)->default('personal');
        });
        Schema::create('refugios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('gestor_id')->unique()->constrained('users')->restrictOnDelete();
            $table->string('nombre', 100);
            $table->timestampsTz();
        });
        Schema::table('animales', function (Blueprint $table) {
            $table->unsignedBigInteger('propietario_id')->nullable()->change();
            $table->foreignId('refugio_id')->nullable()->constrained('refugios')->restrictOnDelete();
            $table->string('estado_refugio', 15)->nullable();
            $table->index(['refugio_id', 'id']);
        });
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE animales ADD CONSTRAINT animales_contexto CHECK (
                (propietario_id IS NOT NULL AND refugio_id IS NULL AND estado_refugio IS NULL)
                OR (propietario_id IS NULL AND refugio_id IS NOT NULL AND estado_refugio IN (\'ingreso\', \'cuarentena\', \'seguimiento\', \'estable\') AND estado_refugio IS NOT NULL)
            )');
        }
        Schema::create('cuidadores_refugio', function (Blueprint $table) {
            $table->id();
            $table->foreignId('refugio_id')->constrained('refugios')->cascadeOnDelete();
            $table->foreignId('usuario_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->boolean('todos');
            $table->jsonb('permisos');
        });
        Schema::create('asignaciones_refugio', function (Blueprint $table) {
            $table->foreignId('cuidador_id')->constrained('cuidadores_refugio')->cascadeOnDelete();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->primary(['cuidador_id', 'animal_id']);
        });
        Schema::create('invitaciones_refugio', function (Blueprint $table) {
            $table->id();
            $table->foreignId('refugio_id')->constrained('refugios')->cascadeOnDelete();
            $table->string('correo', 254);
            $table->string('codigo_hash', 64)->unique();
            $table->boolean('todos');
            $table->jsonb('permisos');
            $table->jsonb('animal_ids');
            $table->timestampTz('caduca_en');
            $table->timestampTz('usado_en')->nullable();
            $table->timestampTz('cancelado_en')->nullable();
            $table->index(['refugio_id', 'correo']);
        });
        Schema::create('movimientos_refugio', function (Blueprint $table) {
            $table->id();
            $table->foreignId('animal_id')->constrained('animales')->cascadeOnDelete();
            $table->string('tipo', 8);
            $table->date('fecha');
            $table->string('procedencia_destino', 200);
            $table->string('motivo', 1000);
            $table->string('autor', 100);
            $table->boolean('adopcion')->default(false);
            $table->jsonb('documento')->nullable();
            $table->index(['animal_id', 'fecha', 'id']);
        });
    }

    public function down(): void
    {
        if (DB::table('animales')->whereNotNull('refugio_id')->exists()) {
            throw new RuntimeException('No se puede revertir esta migración mientras existan animales de refugio.');
        }
        foreach (['movimientos_refugio', 'invitaciones_refugio', 'asignaciones_refugio', 'cuidadores_refugio'] as $tabla) {
            Schema::dropIfExists($tabla);
        }
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE animales DROP CONSTRAINT animales_contexto');
        }
        Schema::table('animales', function (Blueprint $table) {
            $table->dropIndex(['refugio_id', 'id']);
            $table->dropConstrainedForeignId('refugio_id');
            $table->dropColumn('estado_refugio');
            $table->unsignedBigInteger('propietario_id')->nullable(false)->change();
        });
        Schema::dropIfExists('refugios');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('espacio'));
    }
};
