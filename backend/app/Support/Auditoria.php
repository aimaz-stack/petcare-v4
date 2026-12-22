<?php

namespace App\Support;

use App\Models\Animal;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class Auditoria
{
    public static function registrar(
        Animal $animal,
        User $usuario,
        string $entidad,
        int $id,
        string $accion,
        ?array $anterior,
        ?array $nuevo,
        ?string $motivo = null
    ): void {
        DB::table('auditorias')->insert([
            'animal_id' => $animal->id,
            'entidad_tipo' => $entidad,
            'entidad_id' => $id,
            'accion' => $accion,
            'autor' => $usuario->name,
            'motivo' => $motivo,
            'valores_anteriores' => $anterior === null ? null : json_encode($anterior, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'valores_nuevos' => $nuevo === null ? null : json_encode($nuevo, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'ocurrido_en' => now(),
        ]);
    }
}
