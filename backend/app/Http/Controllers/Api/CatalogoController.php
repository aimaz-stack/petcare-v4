<?php

namespace App\Http\Controllers\Api;

use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CatalogoController
{
    public function especies(Request $request): JsonResponse
    {
        return response()->json($this->visible('especies', $request)->orderBy('nombre')->get(['id', 'nombre', 'codigo']));
    }

    public function razas(Request $request): JsonResponse
    {
        return response()->json($this->visible('razas', $request)->orderBy('nombre')->get(['id', 'especie_id', 'nombre']));
    }

    public function medicamentos(Request $request): JsonResponse
    {
        return response()->json(DB::table('medicamentos')->where('usuario_id', AccesoAnimal::titularCatalogo($request))->orderBy('nombre')
            ->get(['id', 'nombre', 'principio_activo', 'formato', 'unidades_por_envase'])->map(function ($medicamento) {
                $medicamento->unidades_por_envase = $medicamento->unidades_por_envase === null
                    ? null : (float) $medicamento->unidades_por_envase;

                return $medicamento;
            }));
    }

    public function crearMedicamento(Request $request): JsonResponse
    {
        $this->comprobarCatalogoRefugio($request, ['tratamientos']);
        $usuario = AccesoAnimal::titularCatalogo($request);
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:100', Rule::unique('medicamentos', 'nombre')->where(
                fn ($q) => $q->where('usuario_id', $usuario)->where('formato', is_string($request->input('formato')) ? $request->input('formato') : '')
            )],
            'principio_activo' => 'nullable|string|max:100',
            'formato' => 'required|in:comprimidos,ml,gotas,pipetas,sobres,cápsulas,unidades',
            'unidades_por_envase' => 'nullable|numeric|decimal:0,3|between:0.001,999999',
        ]);
        $id = DB::table('medicamentos')->insertGetId([...$datos, 'usuario_id' => $usuario]);

        return response()->json([
            'id' => $id,
            ...$datos,
            'principio_activo' => $datos['principio_activo'] ?? null,
            'unidades_por_envase' => isset($datos['unidades_por_envase']) ? (float) $datos['unidades_por_envase'] : null,
        ], 201);
    }

    public function crearEspecie(Request $request): JsonResponse
    {
        $this->comprobarCatalogoRefugio($request, ['ficha', 'movimientos']);
        $datos = $request->validate(['nombre' => ['required', 'string', 'max:100']]);
        $codigo = 'personal-'.Str::ulid();
        $fila = [...$datos, 'codigo' => $codigo];
        $id = DB::table('especies')->insertGetId([...$fila, 'usuario_id' => AccesoAnimal::titularCatalogo($request)]);

        return response()->json(['id' => $id, ...$fila], 201);
    }

    public function crearRaza(Request $request): JsonResponse
    {
        $this->comprobarCatalogoRefugio($request, ['ficha', 'movimientos']);
        $usuario = AccesoAnimal::titularCatalogo($request);
        $datos = $request->validate([
            'especie_id' => ['required', 'integer', Rule::exists('especies', 'id')->where(
                fn (Builder $q) => $q->where(fn (Builder $q) => $q->whereNull('usuario_id')->orWhere('usuario_id', $usuario))
            )],
            'nombre' => ['required', 'string', 'max:100'],
        ]);
        $datos['especie_id'] = (int) $datos['especie_id'];
        $where = [...$datos, 'usuario_id' => $usuario];
        DB::table('razas')->insertOrIgnore($where);
        $id = DB::table('razas')->where($where)->value('id');

        return response()->json(['id' => $id, ...$datos], 201);
    }

    private function visible(string $tabla, Request $request): Builder
    {
        return DB::table($tabla)->where(fn (Builder $q) => $q->whereNull('usuario_id')->orWhere('usuario_id', AccesoAnimal::titularCatalogo($request)));
    }

    private function comprobarCatalogoRefugio(Request $request, array $permisos): void
    {
        if ($request->user()->espacio === 'refugio') {
            abort_unless(array_intersect($permisos, AccesoRefugio::contexto($request)?->permisos ?? []), 403);
        }
    }
}
