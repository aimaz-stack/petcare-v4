<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\MascotaResource;
use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rules\File;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FotografiaController
{
    public function show(Request $request, string $id): StreamedResponse
    {
        $animal = $request->user()->espacio === 'refugio'
            ? AccesoRefugio::animales($request)->findOrFail($id)
            : (AccesoAnimal::visibles($request)->find($id)
                ?? AccesoAnimal::propios($request)->onlyTrashed()->where('deleted_at', '>=', now()->subDays(30))->findOrFail($id));
        $ruta = $animal->fotografia_ruta;
        abort_unless($ruta && Storage::disk('local')->exists($ruta), 404);

        return Storage::disk('local')->response($ruta, headers: [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function store(Request $request, string $id): JsonResponse
    {
        $datos = $request->validate([
            'fotografia' => ['required', 'image', File::types(['jpg', 'jpeg', 'png', 'webp'])->max('5mb')],
        ]);
        [$animal, $anterior] = DB::transaction(function () use ($request, $id, $datos) {
            $animal = AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            $anterior = $animal->fotografia_ruta;
            $ruta = $datos['fotografia']->store('fotografias', 'local');
            abort_unless($ruta, 503, 'No se ha podido guardar la fotografía.');
            $animal->fotografia_ruta = $ruta;
            $animal->save();

            return [$animal->load(['especie', 'raza']), $anterior];
        });
        if ($anterior) {
            Storage::disk('local')->delete($anterior);
        }

        return response()->json(new MascotaResource($animal));
    }

    public function destroy(Request $request, string $id): Response
    {
        $ruta = DB::transaction(function () use ($request, $id) {
            $animal = AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            $ruta = $animal->fotografia_ruta;
            $animal->fotografia_ruta = null;
            $animal->save();

            return $ruta;
        });
        if ($ruta) {
            Storage::disk('local')->delete($ruta);
        }

        return response()->noContent();
    }
}
