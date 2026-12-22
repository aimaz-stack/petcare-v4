<?php

namespace App\Http\Controllers\Api;

use App\Models\User;
use App\Support\AccesoRefugio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class EquipoRefugioController
{
    public function index(Request $request): JsonResponse
    {
        $centro = $this->gestor($request);
        $cuidadores = DB::table('cuidadores_refugio as c')->join('users as u', 'u.id', '=', 'c.usuario_id')
            ->where('c.refugio_id', $centro->id)->orderBy('u.name')->get([
                'c.id', 'c.usuario_id', 'c.todos', 'c.permisos', 'u.name as nombre', 'u.email as correo',
            ]);
        $asignaciones = DB::table('asignaciones_refugio')->whereIn('cuidador_id', $cuidadores->pluck('id'))->orderBy('animal_id')
            ->get()->groupBy('cuidador_id');

        return response()->json($cuidadores->map(fn ($c) => [
            'usuario_id' => $c->usuario_id, 'nombre' => $c->nombre, 'correo' => $c->correo,
            'todos' => (bool) $c->todos, 'permisos' => json_decode($c->permisos, true, flags: JSON_THROW_ON_ERROR),
            'animal_ids' => $asignaciones->get($c->id, collect())->pluck('animal_id')->all(),
        ]));
    }

    public function invitar(Request $request): JsonResponse
    {
        $centro = $this->gestor($request);
        $correo = Str::lower($request->validate(['correo' => 'required|email|max:254'])['correo']);
        $datos = $this->alcance($request, $centro->id);
        $codigo = strtoupper(bin2hex(random_bytes(12)));
        $caduca = now()->addDay();
        DB::transaction(function () use ($centro, $correo, $datos, $codigo, $caduca) {
            DB::table('refugios')->where('id', $centro->id)->lockForUpdate()->firstOrFail();
            $existente = User::where('email', $correo)->first();
            if ($existente && ($existente->espacio !== 'refugio' || AccesoRefugio::paraUsuario($existente))) {
                throw ValidationException::withMessages(['correo' => 'Usa un correo que no pertenezca a una cuenta personal ni a otro equipo.']);
            }
            DB::table('invitaciones_refugio')->where(['refugio_id' => $centro->id, 'correo' => $correo])
                ->whereNull('usado_en')->whereNull('cancelado_en')->update(['cancelado_en' => now()]);
            DB::table('invitaciones_refugio')->insert([
                'refugio_id' => $centro->id, 'correo' => $correo, 'codigo_hash' => hash('sha256', $codigo),
                'caduca_en' => $caduca, 'todos' => $datos['todos'],
                'permisos' => json_encode($datos['permisos'], JSON_THROW_ON_ERROR),
                'animal_ids' => json_encode($datos['animal_ids'], JSON_THROW_ON_ERROR),
            ]);
        });

        return response()->json(['codigo' => $codigo, 'caduca_en' => $caduca->toISOString()], 201);
    }

    public function unirse(Request $request): Response
    {
        $actor = $request->user();
        abort_unless($actor->espacio === 'refugio', 403);
        $codigo = $request->validate(['codigo_refugio' => ['required', 'string', 'regex:/^[0-9A-Fa-f]{24}$/']])['codigo_refugio'];
        DB::transaction(function () use ($actor, $codigo) {
            $cuenta = User::lockForUpdate()->findOrFail($actor->id);
            if (AccesoRefugio::paraUsuario($cuenta)) {
                throw ValidationException::withMessages(['codigo_refugio' => 'Tu cuenta ya pertenece a un refugio.']);
            }
            AccesoRefugio::registrarInvitado($cuenta, $codigo);
        });

        return response()->noContent();
    }

    public function update(Request $request, string $usuario): Response
    {
        $centro = $this->gestor($request);
        $datos = $this->alcance($request, $centro->id);
        DB::transaction(function () use ($centro, $usuario, $datos) {
            $query = DB::table('cuidadores_refugio')->where(['refugio_id' => $centro->id, 'usuario_id' => $usuario]);
            $actual = (clone $query)->lockForUpdate()->firstOrFail();
            $query->update(['todos' => $datos['todos'], 'permisos' => json_encode($datos['permisos'], JSON_THROW_ON_ERROR)]);
            AccesoRefugio::asignar($actual->id, $centro->id, $datos['animal_ids']);
        });

        return response()->noContent();
    }

    public function destroy(Request $request, string $usuario): Response
    {
        $centro = $this->gestor($request);
        $borrado = DB::table('cuidadores_refugio')->where(['refugio_id' => $centro->id, 'usuario_id' => $usuario])->delete();
        abort_unless($borrado, 404);

        return response()->noContent();
    }

    private function gestor(Request $request): object
    {
        $centro = AccesoRefugio::contexto($request);
        abort_unless($centro?->gestor, 403, 'Solo la cuenta gestora puede gestionar cuidadores.');

        return $centro;
    }

    private function alcance(Request $request, int $centro): array
    {
        $datos = $request->validate([
            'todos' => 'required|boolean',
            'animal_ids' => 'nullable|array|max:2000',
            'animal_ids.*' => 'integer|min:1|distinct',
            'permisos' => 'nullable|array|max:5',
            'permisos.*' => 'distinct|in:'.implode(',', AccesoRefugio::PERMISOS),
        ]);
        $todos = $request->boolean('todos');
        $ids = $todos ? [] : array_map('intval', $datos['animal_ids'] ?? []);
        if (! $todos && (! $ids || DB::table('animales')->where('refugio_id', $centro)->whereNull('deleted_at')->whereIn('id', $ids)->count() !== count($ids))) {
            throw ValidationException::withMessages(['animal_ids' => 'Asigna animales de este centro o selecciona todo el refugio.']);
        }

        return ['todos' => $todos, 'animal_ids' => $ids, 'permisos' => $datos['permisos'] ?? []];
    }
}
