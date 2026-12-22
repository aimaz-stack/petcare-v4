<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\MascotaRequest;
use App\Http\Resources\MascotaResource;
use App\Models\Animal;
use App\Models\InvitacionMascota;
use App\Support\AccesoAnimal;
use App\Support\Auditoria;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MascotaController
{
    public function index(Request $request): JsonResponse
    {
        $usuario = $request->user()->id;
        $animales = AccesoAnimal::visibles($request)->with([
            'especie', 'raza', 'colaboraciones' => fn ($q) => $q->where('usuario_id', $usuario),
        ])->orderBy('id')->get();
        $animales->each(fn ($animal) => $animal->setRelation('miColaboracion', $animal->colaboraciones->first()));

        return response()->json(MascotaResource::collection($animales));
    }

    public function store(MascotaRequest $request): JsonResponse
    {
        abort_unless($request->user()->espacio === 'personal', 403);
        $animal = DB::transaction(function () use ($request) {
            $animal = new Animal;
            $animal->propietario_id = $request->user()->id;
            $animal->fill($request->ficha($animal))->save();
            $this->registrarPeso($animal);
            Auditoria::registrar($animal, $request->user(), 'mascota', $animal->id, 'crear', null, $animal->attributesToArray());

            return $animal;
        });

        return response()->json($this->recurso($animal->refresh()), 201);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return response()->json($this->recurso(AccesoAnimal::visibles($request)->findOrFail($id)));
    }

    public function update(MascotaRequest $request, string $id): JsonResponse
    {
        $animal = DB::transaction(function () use ($request, $id) {
            $animal = AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            $anterior = $animal->attributesToArray();
            $animal->fill($request->ficha($animal));
            $pesoCambiado = $animal->isDirty('peso_actual_kg');
            $cambio = $animal->isDirty();
            $animal->save();
            if ($pesoCambiado) {
                $this->registrarPeso($animal);
            }
            if ($cambio) {
                Auditoria::registrar($animal, $request->user(), 'mascota', $animal->id, 'editar', $anterior, $animal->attributesToArray());
            }

            return $animal;
        });

        return response()->json($this->recurso($animal->refresh()));
    }

    public function destroy(Request $request, string $id): Response
    {
        DB::transaction(function () use ($request, $id) {
            $animal = AccesoAnimal::propios($request)->lockForUpdate()->findOrFail($id);
            $request->validate(['contrasena_actual' => ['required', 'string', 'current_password:web']]);
            $animal->delete();
            InvitacionMascota::where('animal_id', $id)->whereNull('usado_en')->whereNull('cancelado_en')->update(['cancelado_en' => now()]);
            Auditoria::registrar($animal, $request->user(), 'mascota', $animal->id, 'eliminar', null, null);
        });

        return response()->noContent();
    }

    public function papelera(Request $request): JsonResponse
    {
        $animales = AccesoAnimal::propios($request)->onlyTrashed()->where('deleted_at', '>=', now()->subDays(30))
            ->with(['especie', 'raza'])->latest('deleted_at')->get();

        return response()->json(MascotaResource::collection($animales));
    }

    public function restaurar(Request $request, string $id): JsonResponse
    {
        $animal = DB::transaction(function () use ($request, $id) {
            $animal = AccesoAnimal::propios($request)->onlyTrashed()->lockForUpdate()->findOrFail($id);
            if ($animal->deleted_at->lt(now()->subDays(30))) {
                throw ValidationException::withMessages(['mascota' => 'Ha pasado el plazo para restaurar esta mascota.']);
            }
            $animal->restore();
            Auditoria::registrar($animal, $request->user(), 'mascota', $animal->id, 'restaurar', null, null);

            return $animal;
        });

        return response()->json($this->recurso($animal));
    }

    public function auditoria(Request $request, string $id): JsonResponse
    {
        $animal = AccesoAnimal::propios($request)->findOrFail($id);
        $pagina = DB::table('auditorias')->where('animal_id', $animal->id)->latest('id')->paginate(20);

        return response()->json($pagina->through(function ($fila) {
            foreach (['valores_anteriores', 'valores_nuevos'] as $campo) {
                $fila->$campo = $fila->$campo === null ? null : json_decode($fila->$campo, true, flags: JSON_THROW_ON_ERROR);
            }
            $fila->ocurrido_en = Carbon::parse($fila->ocurrido_en)->toISOString();

            return $fila;
        }));
    }

    public function contactos(Request $request, string $id): JsonResponse
    {
        $usuario = AccesoAnimal::visibles($request)->findOrFail($id)->propietario;

        return response()->json($usuario->telefono_emergencia ? [
            ['nombre' => $usuario->name, 'telefono' => $usuario->telefono_emergencia],
        ] : []);
    }

    private function recurso(Animal $animal): MascotaResource
    {
        return new MascotaResource($animal->load(['especie', 'raza']));
    }

    private function registrarPeso(Animal $animal): void
    {
        if ($animal->peso_actual_kg !== null) {
            $fecha = today()->toDateString();
            $peso = (float) $animal->peso_actual_kg;
            $animal->historial()->create([
                'creado_por_id' => $animal->propietario_id,
                'clase' => 'pesos',
                'titulo' => "$peso kg",
                'fecha' => $fecha,
                'datos' => ['fecha_peso' => $fecha, 'peso_kg' => $peso],
            ]);
        }
    }
}
