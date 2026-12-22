<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\MascotaResource;
use App\Http\Resources\RegistroSanitarioResource;
use App\Http\Resources\UsuarioResource;
use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use App\Support\Tratamientos;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class ExportacionController
{
    public function __invoke(Request $request): JsonResponse
    {
        $refugio = $request->user()->espacio === 'refugio';
        $query = $refugio ? AccesoRefugio::animales($request) : AccesoAnimal::visibles($request);
        $animales = $query->with(['especie', 'raza'])->get();
        if (! $refugio) {
            $animales = $animales->concat(AccesoAnimal::propios($request)->onlyTrashed()
                ->where('deleted_at', '>=', now()->subDays(30))->with(['especie', 'raza'])->get());
        }
        $contenido = $animales->map(function ($animal) use ($request, $refugio) {
            $historial = $animal->historial()->with('autor')->orderBy('id')->get()->map(function ($registro) use ($animal, $request) {
                $registro->setRelation('animal', $animal);

                return Arr::except((new RegistroSanitarioResource($registro))->resolve($request), ['archivo_url']);
            });
            $tratamientos = DB::table('tratamientos')->where('animal_id', $animal->id)->orderBy('id')->get()->map(function ($t) {
                $ficha = Tratamientos::presentar($t, true);
                $resoluciones = DB::table('resoluciones_dosis')
                    ->whereIn('version_tratamiento_id', array_column($ficha['versiones'], 'id'))->orderBy('id')->get()->map(
                        fn ($r) => [
                            ...Tratamientos::resolucion($r), 'version_tratamiento_id' => $r->version_tratamiento_id,
                            'fecha_hora_programada' => Tratamientos::iso($r->fecha_hora_programada),
                        ]
                    );

                return [...$ficha, 'resoluciones' => $resoluciones];
            });

            return [
                'ficha' => Arr::except((new MascotaResource($animal))->resolve($request), ['foto_url']),
                'historial' => $historial,
                'tratamientos' => $tratamientos,
                'agenda' => DB::table('agenda')->where('animal_id', $animal->id)->orderBy('id')->get(),
                ...($refugio ? ['movimientos' => DB::table('movimientos_refugio')->where('animal_id', $animal->id)
                    ->orderBy('fecha')->orderBy('id')->get(['tipo', 'fecha', 'procedencia_destino', 'motivo', 'autor', 'adopcion'])] : []),
            ];
        });

        return response()->json([
            'exportado_en' => now()->toISOString(),
            'cuenta' => new UsuarioResource($request->user()),
            'animales' => $contenido,
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
