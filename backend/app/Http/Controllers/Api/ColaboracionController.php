<?php

namespace App\Http\Controllers\Api;

use App\Models\Animal;
use App\Models\Colaboracion;
use App\Models\InvitacionMascota;
use App\Support\AccesoAnimal;
use App\Support\Auditoria;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ColaboracionController
{
    public function index(Request $request, string $id): JsonResponse
    {
        $animal = AccesoAnimal::visibles($request)->with('propietario')->findOrFail($id);
        $colaboradores = $animal->colaboraciones()->with('usuario')->orderBy('id')->get()->map($this->presentar(...));

        return response()->json([
            'propietario' => [
                'usuario_id' => $animal->propietario_id,
                'nombre' => $animal->propietario->name,
                'permiso' => 'propietario',
                'permisos' => AccesoAnimal::PERMISOS_CONECTADOS,
            ],
            'colaboradores' => $colaboradores,
        ]);
    }

    public function codigos(Request $request, string $id): JsonResponse
    {
        AccesoAnimal::propios($request)->findOrFail($id);

        return response()->json(
            InvitacionMascota::where('animal_id', $id)->latest('id')->limit(100)->get()->map(
                fn ($codigo) => [
                    ...$codigo->only(['id', 'creado_por_id', 'permisos', 'caduca_en', 'usado_en', 'cancelado_en']),
                    'permiso' => 'ayudante',
                ]
            )
        );
    }

    public function generar(Request $request, string $id): JsonResponse
    {
        $permisos = $this->validarPermisos($request, true);
        $codigo = strtoupper(bin2hex(random_bytes(12)));
        DB::transaction(function () use ($request, $id, $codigo, $permisos) {
            $animal = AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            InvitacionMascota::create([
                'animal_id' => $animal->id,
                'creado_por_id' => $request->user()->id,
                'codigo_hash' => hash('sha256', $codigo),
                'permisos' => $permisos,
                'caduca_en' => now()->addMinutes(20),
            ]);
        });

        return response()->json(['codigo' => $codigo], 201);
    }

    public function cancelar(Request $request, string $id, string $registro): Response
    {
        DB::transaction(function () use ($request, $id, $registro) {
            AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            $codigo = InvitacionMascota::where('animal_id', $id)->findOrFail($registro);
            if (! $codigo->usado_en && ! $codigo->cancelado_en) {
                $codigo->update(['cancelado_en' => now()]);
            }
        });

        return response()->noContent();
    }

    public function consultar(Request $request): JsonResponse
    {
        abort_unless($request->user()->espacio === 'personal', 403);
        $invitacion = $this->invitacion($request);
        $animal = Animal::findOrFail($invitacion->animal_id);

        return response()->json([
            'nombre' => $animal->nombre,
            'permiso' => 'ayudante',
            'permisos' => $invitacion->permisos,
            'caduca_en' => $invitacion->caduca_en,
        ]);
    }

    public function aceptar(Request $request): JsonResponse
    {
        abort_unless($request->user()->espacio === 'personal', 403);
        $inicial = $this->invitacion($request);
        $id = DB::transaction(function () use ($request, $inicial) {
            $actor = $request->user();
            $animal = Animal::lockForUpdate()->findOrFail($inicial->animal_id);
            $invitacion = $this->invitacion($request);
            $vinculo = $animal->colaboraciones()->withTrashed()->where('usuario_id', $actor->id)->first();
            if ($animal->propietario_id === $actor->id || ($vinculo && ! $vinculo->trashed())) {
                throw ValidationException::withMessages(['codigo' => 'Ya tienes acceso a esta mascota.']);
            }
            if ($vinculo) {
                $vinculo->permisos = $invitacion->permisos;
                $vinculo->eliminado_por_id = null;
                $vinculo->restore();
            } else {
                $animal->colaboraciones()->create(['usuario_id' => $actor->id, 'permisos' => $invitacion->permisos]);
            }
            $invitacion->update(['usado_en' => now()]);
            Auditoria::registrar($animal, $actor, 'colaboradores', $actor->id, 'aceptar', null, ['permisos' => $invitacion->permisos]);

            return $animal->id;
        });

        return response()->json(['mascota_id' => $id]);
    }

    public function editar(Request $request, string $id, string $usuario): JsonResponse
    {
        $permisos = $this->validarPermisos($request);
        $vinculo = DB::transaction(function () use ($request, $id, $usuario, $permisos) {
            $animal = AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            $vinculo = $animal->colaboraciones()->where('usuario_id', $usuario)->firstOrFail();
            $anterior = $vinculo->permisos;
            $vinculo->update(['permisos' => $permisos]);
            if (! in_array('agenda', $permisos, true)) {
                $this->desasignar($animal->id, (int) $usuario);
            }
            Auditoria::registrar($animal, $request->user(), 'colaboradores', (int) $usuario, 'editar', ['permisos' => $anterior], ['permisos' => $permisos]);

            return $vinculo->load('usuario');
        });

        return response()->json($this->presentar($vinculo));
    }

    public function retirar(Request $request, string $id, string $usuario): Response
    {
        $actor = $request->user();
        DB::transaction(function () use ($request, $id, $usuario, $actor) {
            $query = $actor->id === (int) $usuario ? AccesoAnimal::visibles($request) : AccesoAnimal::propios($request);
            $animal = $query->lockForUpdate()->findOrFail($id);
            $vinculo = $animal->colaboraciones()->where('usuario_id', $usuario)->firstOrFail();
            $vinculo->eliminado_por_id = $actor->id;
            $vinculo->save();
            $vinculo->delete();
            $this->desasignar($animal->id, (int) $usuario);
            Auditoria::registrar($animal, $actor, 'colaboradores', (int) $usuario, 'revocar', ['permisos' => $vinculo->permisos], null);
        });

        return response()->noContent();
    }

    public function papelera(Request $request): JsonResponse
    {
        $usuario = $request->user()->id;
        $vinculos = Colaboracion::onlyTrashed()->where('eliminado_por_id', $usuario)
            ->where('deleted_at', '>=', now()->subDays(30))
            ->whereHas('animal')
            ->where(fn ($q) => $q->where('usuario_id', $usuario)
                ->orWhereHas('animal', fn ($animal) => $animal->where('propietario_id', $usuario)))
            ->with(['animal', 'usuario'])->latest('deleted_at')->get()
            ->map(fn ($v) => [
                ...$this->presentar($v),
                'mascota_id' => $v->animal_id,
                'mascota_nombre' => $v->animal->nombre,
                'mascota_foto_url' => $v->animal->propietario_id === $usuario && $v->animal->fotografia_ruta
                    ? route('mascotas.fotografia', ['id' => $v->animal_id], false) : null,
                'es_propia' => $v->usuario_id === $usuario,
                'restaurable' => true,
            ])->values();

        return response()->json($vinculos);
    }

    public function restaurar(Request $request, string $id, string $usuario): Response
    {
        DB::transaction(function () use ($request, $id, $usuario) {
            $actor = $request->user();
            $animal = Animal::lockForUpdate()->findOrFail($id);
            $vinculo = $animal->colaboraciones()->onlyTrashed()->where('usuario_id', $usuario)->firstOrFail();
            abort_unless(
                $vinculo->eliminado_por_id === $actor->id && ($actor->id === (int) $usuario || $animal->propietario_id === $actor->id),
                404
            );
            if ($vinculo->deleted_at->lt(now()->subDays(30))) {
                throw ValidationException::withMessages(['colaboracion' => 'El plazo de restauración ha caducado.']);
            }
            $vinculo->eliminado_por_id = null;
            $vinculo->restore();
            Auditoria::registrar($animal, $actor, 'colaboradores', (int) $usuario, 'restaurar', null, ['permisos' => $vinculo->permisos]);
        });

        return response()->noContent();
    }

    private function validarPermisos(Request $request, bool $pedirContrasena = false): array
    {
        return $request->validate([
            'permiso' => 'sometimes|in:ayudante',
            'permisos' => 'nullable|array|max:'.count(AccesoAnimal::PERMISOS_CONECTADOS),
            'permisos.*' => ['distinct', Rule::in(AccesoAnimal::PERMISOS_CONECTADOS)],
            ...($pedirContrasena ? ['contrasena_actual' => 'required|string|max:72|current_password:web'] : []),
        ])['permisos'] ?? [];
    }

    private function invitacion(Request $request): InvitacionMascota
    {
        $codigo = $request->validate(['codigo' => ['required', 'string', 'regex:/^[0-9A-Fa-f]{24}$/']])['codigo'];
        $invitacion = InvitacionMascota::where('codigo_hash', hash('sha256', strtoupper($codigo)))->first();
        if (! $invitacion || $invitacion->usado_en || $invitacion->cancelado_en || $invitacion->caduca_en->lte(now())) {
            throw ValidationException::withMessages(['codigo' => 'El código no existe, ha caducado o ya se ha usado.']);
        }

        return $invitacion;
    }

    private function presentar(Colaboracion $vinculo): array
    {
        return [
            'usuario_id' => $vinculo->usuario_id,
            'nombre' => $vinculo->usuario->name,
            'permiso' => 'ayudante',
            'permisos' => $vinculo->permisos,
            'creado_en' => $vinculo->created_at->toISOString(),
            'eliminado_en' => $vinculo->deleted_at?->toISOString(),
        ];
    }

    private function desasignar(int $animal, int $usuario): void
    {
        DB::table('agenda')->where(['animal_id' => $animal, 'responsable_id' => $usuario])
            ->where('estado', 'pendiente')->update(['responsable_id' => null, 'updated_at' => now()]);
    }
}
