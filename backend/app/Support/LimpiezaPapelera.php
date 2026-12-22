<?php

namespace App\Support;

use App\Models\Animal;
use App\Models\Colaboracion;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class LimpiezaPapelera
{
    public function ejecutar(): int
    {
        $limite = now()->subDays(30);
        $borrados = 0;
        Animal::onlyTrashed()->where('deleted_at', '<', $limite)->select('id')->chunkById(100,
            function ($lote) use ($limite, &$borrados) {
                foreach ($lote as $fila) {
                    $rutas = DB::transaction(function () use ($fila, $limite) {
                        $animal = Animal::onlyTrashed()->where('deleted_at', '<', $limite)->lockForUpdate()->find($fila->id);
                        if (! $animal) {
                            return null;
                        }
                        $rutas = self::rutas($animal);
                        $animal->forceDelete();

                        return $rutas;
                    });
                    if ($rutas !== null) {
                        Storage::disk('local')->delete($rutas);
                        $borrados++;
                    }
                }
            }
        );
        Colaboracion::onlyTrashed()->where('deleted_at', '<', $limite)->forceDelete();

        return $borrados;
    }

    public static function rutas(Animal $animal): array
    {
        $rutas = $animal->fotografia_ruta ? [$animal->fotografia_ruta] : [];
        foreach ($animal->historial()->withTrashed()->where('clase', 'archivos')->cursor() as $registro) {
            if ($ruta = $registro->datos['archivo_ruta'] ?? null) {
                $rutas[] = $ruta;
            }
        }

        return $rutas;
    }
}
