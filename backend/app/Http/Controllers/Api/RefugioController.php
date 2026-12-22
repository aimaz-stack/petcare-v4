<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\MascotaRequest;
use App\Http\Resources\MascotaResource;
use App\Http\Resources\RegistroSanitarioResource;
use App\Models\Animal;
use App\Support\AccesoRefugio;
use App\Support\Auditoria;
use App\Support\Tratamientos;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RefugioController
{
    private const ESTADOS = 'ingreso,cuarentena,seguimiento,estable';

    public function index(Request $request): JsonResponse
    {
        $acceso = AccesoRefugio::contexto($request);
        $animales = AccesoRefugio::animales($request)->with(['especie', 'raza'])->orderBy('id')->get();
        $movimientos = DB::table('movimientos_refugio')->whereIn('animal_id', $animales->modelKeys())
            ->orderBy('fecha')->orderBy('id')->get($this->columnasMovimiento())->groupBy('animal_id');

        return response()->json([
            'nombre' => $acceso?->nombre,
            'gestor' => $acceso?->gestor ?? false,
            'permisos' => $acceso?->permisos ?? [],
            'animales' => $animales->map(fn ($animal) => $this->presentar($request, $animal, $movimientos->get($animal->id, collect())->all())),
        ]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return response()->json($this->presentar($request, AccesoRefugio::animales($request)->findOrFail($id)));
    }

    public function store(MascotaRequest $request): JsonResponse
    {
        $acceso = $this->permiso($request, 'movimientos');
        $movimiento = $this->validarMovimiento($request, true);
        $animal = DB::transaction(function () use ($request, $acceso, $movimiento) {
            DB::table('refugios')->where('id', $acceso->id)->lockForUpdate()->firstOrFail();
            $animal = new Animal;
            $animal->refugio_id = $acceso->id;
            $animal->estado_refugio = $movimiento['estado'] ?? 'ingreso';
            $animal->fill($request->ficha($animal))->save();
            $this->movimiento($request, $animal, $movimiento, 'entrada');
            if (! $acceso->todos) {
                DB::table('asignaciones_refugio')->insert(['cuidador_id' => $acceso->cuidador_id, 'animal_id' => $animal->id]);
            }

            return $animal;
        });

        return response()->json($this->presentar($request, $animal->refresh()), 201);
    }

    public function update(MascotaRequest $request, string $id): JsonResponse
    {
        $this->permiso($request, 'ficha');
        $animal = DB::transaction(function () use ($request, $id) {
            $animal = AccesoRefugio::animales($request)->lockForUpdate()->findOrFail($id);
            $animal->fill($request->ficha($animal));
            $pesoCambiado = $animal->isDirty('peso_actual_kg');
            $animal->save();
            if ($pesoCambiado && $animal->peso_actual_kg !== null) {
                $peso = (float) $animal->peso_actual_kg;
                $fecha = today()->toDateString();
                $animal->historial()->create([
                    'creado_por_id' => $request->user()->id, 'clase' => 'pesos', 'titulo' => "$peso kg",
                    'fecha' => $fecha, 'datos' => ['peso_kg' => $peso, 'fecha_peso' => $fecha],
                ]);
            }

            return $animal;
        });

        return response()->json($this->presentar($request, $animal->refresh()));
    }

    public function estado(Request $request, string $id): JsonResponse
    {
        $this->permiso($request, 'movimientos');
        $datos = $request->validate(['estado' => 'required|in:'.self::ESTADOS]);
        $animal = DB::transaction(function () use ($request, $id, $datos) {
            $animal = AccesoRefugio::animales($request)->lockForUpdate()->findOrFail($id);
            AccesoRefugio::exigirPresencia($animal);
            $antes = $animal->estado_refugio;
            $animal->estado_refugio = $datos['estado'];
            $animal->save();
            Auditoria::registrar($animal, $request->user(), 'mascota', $animal->id, 'estado', ['estado' => $antes], $datos);

            return $animal;
        });

        return response()->json($this->presentar($request, $animal));
    }

    public function estancia(Request $request, string $id): JsonResponse
    {
        $this->permiso($request, 'movimientos');
        $datos = $this->validarMovimiento($request);
        $animal = DB::transaction(function () use ($request, $id, $datos) {
            $animal = AccesoRefugio::animales($request)->lockForUpdate()->findOrFail($id);
            $ultimo = DB::table('movimientos_refugio')->where('animal_id', $id)->orderByDesc('fecha')->latest('id')->first(['tipo', 'fecha']);
            if ($datos['tipo'] === $ultimo?->tipo) {
                throw ValidationException::withMessages(['tipo' => 'El último movimiento ya es de ese tipo.']);
            }
            if ($ultimo && $datos['fecha'] < $ultimo->fecha) {
                throw ValidationException::withMessages(['fecha' => 'El movimiento no puede ser anterior al último.']);
            }
            $mid = $this->movimiento($request, $animal, $datos, $datos['tipo']);
            if ($datos['tipo'] === 'salida') {
                $salida = DB::table('movimientos_refugio')->where('id', $mid)->first($this->columnasMovimiento());
                $documento = $this->documento($request, $animal, $salida);
                DB::table('movimientos_refugio')->where('id', $mid)->update([
                    'documento' => json_encode($documento, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                ]);
                if ($request->boolean('cerrar_cuidados')) {
                    $this->cerrarCuidados($request, $animal);
                }
            } else {
                $animal->estado_refugio = $datos['estado'] ?? 'ingreso';
                $animal->save();
            }

            return $animal;
        });

        return response()->json($this->presentar($request, $animal), 201);
    }

    public function salida(Request $request, string $id, string $registro): JsonResponse
    {
        $animal = AccesoRefugio::animales($request)->findOrFail($id);
        $salida = DB::table('movimientos_refugio')->where(['animal_id' => $id, 'id' => $registro, 'tipo' => 'salida'])->firstOrFail();

        return response()->json($salida->documento
            ? json_decode($salida->documento, true, flags: JSON_THROW_ON_ERROR)
            : $this->documento($request, $animal, $salida));
    }

    public function contactos(Request $request, string $id): JsonResponse
    {
        AccesoRefugio::animales($request)->findOrFail($id);

        return response()->json([]);
    }

    private function permiso(Request $request, string $permiso): object
    {
        $acceso = AccesoRefugio::contexto($request);
        abort_unless($acceso && in_array($permiso, $acceso->permisos, true), 403, 'No tienes permiso para realizar este cambio.');

        return $acceso;
    }

    private function validarMovimiento(Request $request, bool $alta = false): array
    {
        return $request->validate([
            'tipo' => $alta ? 'exclude' : 'required|in:entrada,salida',
            'fecha' => 'required|date_format:Y-m-d|before_or_equal:today',
            'procedencia_destino' => 'required|string|max:200',
            'motivo' => 'required|string|max:1000',
            'estado' => 'nullable|in:'.self::ESTADOS,
            'adopcion' => 'nullable|boolean',
            'cerrar_cuidados' => 'nullable|boolean',
        ]);
    }

    private function movimiento(Request $request, Animal $animal, array $datos, string $tipo): int
    {
        $movimiento = [
            ...Arr::only($datos, ['fecha', 'procedencia_destino', 'motivo']),
            'tipo' => $tipo,
            'autor' => $request->user()->name,
            'adopcion' => $tipo === 'salida' && $request->boolean('adopcion'),
        ];
        $id = DB::table('movimientos_refugio')->insertGetId([...$movimiento, 'animal_id' => $animal->id]);
        Auditoria::registrar($animal, $request->user(), 'refugio', $id, $tipo, null, $movimiento);

        return $id;
    }

    private function presentar(Request $request, Animal $animal, ?array $movimientos = null): array
    {
        return [
            'mascota' => new MascotaResource($animal->loadMissing(['especie', 'raza'])),
            'estado' => $animal->estado_refugio,
            'movimientos' => array_map($this->presentarMovimiento(...), $movimientos ?? DB::table('movimientos_refugio')
                ->where('animal_id', $animal->id)->orderBy('fecha')->orderBy('id')->get($this->columnasMovimiento())->all()),
        ];
    }

    private function documento(Request $request, Animal $animal, object $salida): array
    {
        $historial = $animal->historial()->with('autor')->where(fn ($q) => $q->whereNull('fecha')->orWhere('fecha', '<=', $salida->fecha))
            ->orderByDesc('fecha')->latest('id')->get()
            ->map(function ($r) use ($request, $animal) {
                $r->setRelation('animal', $animal);

                return Arr::except((new RegistroSanitarioResource($r))->resolve($request), ['archivo_url']);
            })->all();
        $tratamientos = [];
        foreach (DB::table('tratamientos')->where('animal_id', $animal->id)->orderBy('id')->get() as $t) {
            $ficha = Tratamientos::presentar($t, false);
            $versiones = array_values(array_filter($ficha['versiones'], static fn ($p) => $p['fecha_inicio'] <= $salida->fecha
                && CarbonImmutable::parse($p['vigor_desde_en'])->setTimezone($p['zona_horaria'])->toDateString() <= $salida->fecha));
            if ($versiones) {
                $tratamientos[] = [...$ficha, 'versiones' => $versiones, 'version_actual' => end($versiones)];
            }
        }

        return [
            'mascota' => [...(new MascotaResource($animal->loadMissing(['especie', 'raza'])))->resolve($request), 'foto_url' => null],
            'salida' => $this->presentarMovimiento($salida),
            'historial' => $historial,
            'tratamientos' => $tratamientos,
        ];
    }

    private function cerrarCuidados(Request $request, Animal $animal): void
    {
        foreach (DB::table('tratamientos')->where(['animal_id' => $animal->id, 'estado' => 'en_curso'])->pluck('id') as $id) {
            Tratamientos::cerrarPauta($id);
            DB::table('tratamientos')->where('id', $id)->update(['estado' => 'finalizado', 'updated_at' => now()]);
            Auditoria::registrar($animal, $request->user(), 'tratamientos', $id, 'cerrar', ['estado' => 'en_curso'], ['estado' => 'finalizado'], 'Salida del refugio');
        }
        foreach (DB::table('agenda')->where('animal_id', $animal->id)->whereIn('estado', ['pendiente', 'programada', 'pendiente_confirmacion'])->get() as $cita) {
            DB::table('agenda')->where('id', $cita->id)->update(['estado' => 'cancelada', 'updated_at' => now()]);
            Auditoria::registrar($animal, $request->user(), $cita->tipo, $cita->id, 'resolver', ['estado' => $cita->estado], ['estado' => 'cancelada'], 'Salida del refugio');
        }
    }

    private function columnasMovimiento(): array
    {
        return ['id', 'animal_id', 'tipo', 'fecha', 'procedencia_destino', 'motivo', 'autor', 'adopcion'];
    }

    private function presentarMovimiento(object $fila): array
    {
        return [
            ...Arr::except(Arr::only((array) $fila, $this->columnasMovimiento()), 'animal_id'),
            'adopcion' => (bool) $fila->adopcion,
        ];
    }
}
