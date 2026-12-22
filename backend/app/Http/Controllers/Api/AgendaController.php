<?php

namespace App\Http\Controllers\Api;

use App\Models\Animal;
use App\Models\RegistroSanitario;
use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use App\Support\Auditoria;
use App\Support\Tratamientos;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AgendaController
{
    private const TIPOS = ['citas' => 'cita', 'tareas' => 'tarea'];

    private const ABIERTOS = ['pendiente', 'programada', 'pendiente_confirmacion'];

    public function index(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'desde' => 'required|date_format:Y-m-d',
            'hasta' => 'required|date_format:Y-m-d|after_or_equal:desde',
            'mascota_id' => 'nullable|integer|min:1',
            'tipo' => 'nullable|in:cita,tarea,vacuna,desparasitacion,dosis,reposicion_stock',
            'incluir_atrasados' => 'nullable|boolean',
            'zona_horaria' => 'nullable|timezone',
        ]);
        $zona = $datos['zona_horaria'] ?? 'UTC';
        $desde = Carbon::parse($datos['desde'], $zona);
        $hasta = Carbon::parse($datos['hasta'], $zona)->addDay();
        $hoy = Carbon::today($zona)->toDateString();
        $tipo = $datos['tipo'] ?? null;
        if ($desde->diffInDays($hasta) > 366) {
            throw ValidationException::withMessages(['hasta' => 'Selecciona un intervalo de hasta 366 días.']);
        }

        $usuario = $request->user()->id;
        $animales = AccesoAnimal::contexto($request)
            ->when(isset($datos['mascota_id']), fn ($q) => $q->whereKey($datos['mascota_id']))
            ->with(['colaboraciones' => fn ($q) => $q->where('usuario_id', $usuario)])
            ->get()->keyBy('id');
        $animales->each(fn ($animal) => $animal->setRelation('miColaboracion', $animal->colaboraciones->first()));
        if (isset($datos['mascota_id']) && $animales->isEmpty()) {
            abort(404);
        }
        $estancias = [];
        if ($request->is('api/refugio/*')) {
            $movimientos = DB::table('movimientos_refugio')->whereIn('animal_id', $animales->keys())->orderBy('fecha')->orderBy('id')
                ->get(['animal_id', 'tipo', 'fecha'])->groupBy('animal_id');
            $animales = $animales->filter(function ($animal) use ($movimientos, &$estancias, $hoy) {
                $estancias[$animal->id] = AccesoRefugio::estancia($animal->id, $movimientos->get($animal->id, collect()));

                return $estancias[$animal->id]($hoy);
            });
        }
        $enEstancia = static fn ($id, $fecha) => ! isset($estancias[$id]) || $estancias[$id]($fecha);
        $eventos = collect();
        $limite = 500;
        $atrasados = $request->boolean('incluir_atrasados');
        if (! $tipo || in_array($tipo, self::TIPOS, true)) {
            $eventos = DB::table('agenda')->whereIn('animal_id', $animales->keys())
                ->where('instante', '<', $hasta->copy()->utc())
                ->where(function ($q) use ($desde, $atrasados) {
                    $q->where('instante', '>=', $desde->copy()->utc());
                    if ($atrasados) {
                        $q->orWhereIn('estado', self::ABIERTOS);
                    }
                })
                ->when($tipo, fn ($q) => $q->where('tipo', $tipo))
                ->orderBy('instante')->orderBy('id')->limit($limite + 1)->get()
                ->map(fn ($r) => $this->evento($r, $animales[$r->animal_id], $usuario, $zona))
                ->filter(fn ($e) => $enEstancia($e['mascota_id'], $e['fecha']));
        }
        foreach ([
            'vacunas' => ['vacuna', 'proxima_dosis_fecha'],
            'desparasitaciones' => ['desparasitacion', 'proxima_aplicacion_fecha'],
        ] as $clase => [$tipoPrevision, $campo]) {
            if ($tipo && $tipo !== $tipoPrevision) {
                continue;
            }
            $campoJson = 'datos->'.$campo;
            $previsiones = RegistroSanitario::query()->whereIn('animal_id', $animales->keys())
                ->where('clase', $clase)->whereNull('prevision_atendida_en')
                ->where($campoJson, '<=', $datos['hasta'])
                ->when(! $atrasados, fn ($q) => $q->where($campoJson, '>=', $datos['desde']))
                ->orderBy($campoJson)->orderBy('id')->limit($limite + 1)->get();
            foreach ($previsiones as $r) {
                $fecha = $r->datos[$campo];
                if (! $enEstancia($r->animal_id, $fecha)) {
                    continue;
                }
                $eventos->push([
                    'clave' => "$tipoPrevision:$r->id",
                    'id' => $r->id,
                    'mascota_id' => $r->animal_id,
                    'mascota_nombre' => $animales[$r->animal_id]->nombre,
                    'titulo' => $r->titulo,
                    'tipo' => $tipoPrevision,
                    'fecha' => $fecha,
                    'instante' => null,
                    'estado' => $fecha < $hoy ? 'atrasada' : 'programada',
                    'puede_editar' => false,
                    'puede_resolver' => in_array('historial', AccesoAnimal::permisos($animales[$r->animal_id], $usuario), true),
                    'datos' => $r->datos,
                ]);
            }
        }
        if (! $tipo || in_array($tipo, ['dosis', 'reposicion_stock'], true)) {
            $desdeDosis = $atrasados ? $hasta->copy()->subDays(366) : $desde;
            foreach (DB::table('tratamientos')->whereIn('animal_id', $animales->keys())->orderBy('id')->cursor() as $t) {
                $animal = $animales[$t->animal_id];
                $permisos = AccesoAnimal::permisos($animal, $usuario);
                $versiones = Tratamientos::pautas($t->id);
                if ($tipo !== 'reposicion_stock') {
                    $dosis = Tratamientos::dosis($t, $desdeDosis->copy()->subDay()->toDateString(),
                        $hasta->toDateString(), $versiones);
                    foreach ($dosis as $d) {
                        $fecha = Carbon::parse($d['fecha_hora_programada'])->setTimezone($zona)->toDateString();
                        if (! $enEstancia($t->animal_id, $fecha) || $fecha > $datos['hasta']
                            || ($fecha < $datos['desde'] && (! $atrasados || $d['estado'] !== 'atrasada'))) {
                            continue;
                        }
                        $eventos->push([
                            'clave' => $d['dosis_clave'], 'id' => $t->id, 'mascota_id' => $t->animal_id,
                            'mascota_nombre' => $animal->nombre, 'titulo' => $t->nombre, 'tipo' => 'dosis',
                            'fecha' => $fecha, 'instante' => $d['fecha_hora_programada'], 'estado' => $d['estado'],
                            'puede_editar' => false,
                            'puede_resolver' => in_array('dosis', $permisos, true) && ! $d['cancelado'] && ! $d['resolucion'],
                            'datos' => $d,
                        ]);
                    }
                }
                if ($tipo !== 'dosis' && ($resumen = Tratamientos::resumenStock($t, end($versiones)))
                    && ($fecha = $resumen['fecha_aviso']) && $fecha <= $datos['hasta']
                    && ($fecha >= $datos['desde'] || $atrasados) && $enEstancia($t->animal_id, $fecha)) {
                    $eventos->push([
                        'clave' => 'stock:'.$t->id, 'id' => $t->id, 'mascota_id' => $t->animal_id,
                        'mascota_nombre' => $animal->nombre, 'titulo' => $t->nombre, 'tipo' => 'reposicion_stock',
                        'fecha' => $fecha, 'instante' => null, 'estado' => $resumen['alerta'] ? 'atrasada' : 'pendiente',
                        'puede_editar' => false, 'puede_resolver' => in_array('tratamientos', $permisos, true), 'datos' => $resumen,
                    ]);
                }
                if ($eventos->count() > $limite) {
                    $eventos = $eventos->sortBy(fn ($e) => [$e['fecha'], $e['instante'] ?? '', $e['clave']])->take($limite + 1)->values();
                }
            }
        }

        return response()->json([
            'eventos' => $eventos->sortBy(fn ($e) => [$e['fecha'], $e['instante'] ?? '', $e['clave']])->take($limite)->values(),
            'limitado' => $eventos->count() > $limite,
        ]);
    }

    public function store(Request $request, string $id, string $clase): JsonResponse
    {
        return $this->guardar($request, $id, $clase);
    }

    public function estadisticas(Request $request): JsonResponse
    {
        $agenda = $this->index($request)->getData(true);
        $ids = AccesoAnimal::visibles($request)->select('id');
        $consultas = RegistroSanitario::query()->whereIn('animal_id', $ids)
            ->where('clase', 'consultas')->whereBetween('fecha', [$request->query('desde'), $request->query('hasta')])
            ->orderBy('fecha')->orderBy('id')->limit(501)->get(['animal_id', 'fecha']);
        $zona = $request->query('zona_horaria') ?? 'UTC';
        $dosis = DB::table('resoluciones_dosis as r')->join('pautas_tratamiento as p', 'p.id', '=', 'r.version_tratamiento_id')
            ->join('tratamientos as t', 't.id', '=', 'p.tratamiento_id')->whereIn('t.animal_id', clone $ids)
            ->where('r.estado', 'administrada')
            ->where('r.fecha_hora_real', '>=', Carbon::parse($request->query('desde'), $zona)->utc())
            ->where('r.fecha_hora_real', '<', Carbon::parse($request->query('hasta'), $zona)->addDay()->utc())
            ->orderBy('r.fecha_hora_real')->orderBy('r.id')->limit(501)->get(['t.animal_id', 'r.fecha_hora_real']);

        return response()->json([
            'cuidados' => $agenda['eventos'],
            'registros' => $consultas->take(500)->map(
                fn ($fila) => ['mascota_id' => $fila->animal_id, 'tipo' => 'consulta', 'fecha' => $fila->fecha]
            )->concat($dosis->take(500)->map(
                fn ($fila) => ['mascota_id' => $fila->animal_id, 'tipo' => 'dosis', 'fecha' => Carbon::parse($fila->fecha_hora_real, 'UTC')->setTimezone($zona)->toDateString()]
            )),
            'limitado' => $agenda['limitado'] || $consultas->count() > 500 || $dosis->count() > 500,
        ]);
    }

    public function update(Request $request, string $id, string $clase, string $registro): JsonResponse
    {
        return $this->guardar($request, $id, $clase, $registro);
    }

    public function resolver(Request $request, string $id, string $clase, string $registro): JsonResponse
    {
        $tipo = $this->tipo($clase);
        $animal = AccesoAnimal::contexto($request)->findOrFail($id);
        AccesoAnimal::comprobar($animal, $request, 'agenda');
        $datos = $request->validate([
            'estado' => ['required', Rule::in($tipo === 'cita' ? ['realizada', 'cancelada'] : ['completada', 'pendiente', 'cancelada'])],
            'consulta_veterinaria_id' => ['nullable', 'integer', Rule::exists('registros_sanitarios', 'id')->where(
                fn ($q) => $q->where('animal_id', $id)->where('clase', 'consultas')->whereNull('deleted_at')
            )],
        ]);
        [$evento, $animal] = DB::transaction(function () use ($request, $id, $tipo, $registro, $datos) {
            $animal = AccesoAnimal::contexto($request)->lockForUpdate()->findOrFail($id);
            AccesoAnimal::comprobar($animal, $request, 'agenda');
            AccesoRefugio::exigirPresencia($animal);
            $usuario = $request->user()->id;
            $propietario = $animal->refugio_id !== null || $animal->propietario_id === $usuario;
            $query = $this->consulta($animal->id, $tipo, $registro);
            $antes = (clone $query)->lockForUpdate()->firstOrFail();
            if (! in_array($antes->estado, self::ABIERTOS, true)) {
                throw ValidationException::withMessages(['estado' => 'Este evento ya se ha resuelto.']);
            }
            if (! $propietario) {
                abort_unless($tipo === 'tarea' && $antes->estado === 'pendiente' && $datos['estado'] === 'completada', 403);
                $query->update([
                    'estado' => 'pendiente_confirmacion',
                    'realizado_por_ayudante_id' => $usuario,
                    'realizado_en' => now(),
                    'updated_at' => now(),
                ]);
            } else {
                if ($datos['estado'] === 'pendiente' && $antes->estado !== 'pendiente_confirmacion') {
                    throw ValidationException::withMessages(['estado' => 'Solo se puede reabrir una tarea pendiente de confirmación.']);
                }
                $query->update([
                    'estado' => $datos['estado'],
                    'consulta_veterinaria_id' => $tipo === 'cita' && $datos['estado'] === 'realizada' ? ($datos['consulta_veterinaria_id'] ?? null) : null,
                    'realizado_por_ayudante_id' => $datos['estado'] === 'pendiente' ? null : $antes->realizado_por_ayudante_id,
                    'realizado_en' => $datos['estado'] === 'pendiente' ? null : $antes->realizado_en,
                    'updated_at' => now(),
                ]);
            }
            $nuevo = $query->first();
            Auditoria::registrar($animal, $request->user(), $tipo, $nuevo->id, $propietario ? 'resolver' : 'enviar_confirmacion', (array) $antes, (array) $nuevo);

            return [$nuevo, $animal];
        });

        return response()->json($this->evento($evento, $animal, $request->user()->id, 'UTC'));
    }

    public function destroy(Request $request, string $id, string $clase, string $registro): Response
    {
        $tipo = $this->tipo($clase);
        $animal = AccesoAnimal::propios($request)->findOrFail($id);
        $motivo = $request->validate(['motivo' => 'required|string|max:1000'])['motivo'];
        DB::transaction(function () use ($request, $animal, $tipo, $registro, $motivo) {
            $query = $this->consulta($animal->id, $tipo, $registro);
            $antes = (clone $query)->lockForUpdate()->firstOrFail();
            if (! in_array($antes->estado, self::ABIERTOS, true)) {
                throw ValidationException::withMessages(['estado' => 'Solo se puede eliminar un evento abierto.']);
            }
            $query->delete();
            Auditoria::registrar($animal, $request->user(), $tipo, $antes->id, 'eliminar', (array) $antes, null, $motivo);
        });

        return response()->noContent();
    }

    private function guardar(Request $request, string $id, string $clase, ?string $registro = null): JsonResponse
    {
        $tipo = $this->tipo($clase);
        $animales = $request->is('api/refugio/*') ? AccesoRefugio::animales($request) : AccesoAnimal::propios($request);
        $animal = (clone $animales)->findOrFail($id);
        AccesoAnimal::comprobar($animal, $request, 'agenda');
        $campo = $tipo === 'cita' ? 'fecha_hora_inicio' : 'fecha_hora_programada';
        $datos = $request->validate([
            'titulo' => 'required|string|max:150',
            $campo => ['required', 'string', 'date', 'regex:/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/'],
            'descripcion' => 'nullable|string|max:4000',
            'lugar' => 'nullable|string|max:200',
            'responsable_id' => ['nullable', 'integer'],
        ]);
        $valores = [
            'titulo' => $datos['titulo'],
            'instante' => Carbon::parse($datos[$campo])->utc(),
            'descripcion' => $datos['descripcion'] ?? null,
            'lugar' => $tipo === 'cita' ? ($datos['lugar'] ?? null) : null,
            'responsable_id' => $tipo === 'tarea' ? ($datos['responsable_id'] ?? null) : null,
            'updated_at' => now(),
        ];
        $evento = DB::transaction(function () use ($request, $animales, $animal, $tipo, $registro, $valores) {
            $animal = $animales->lockForUpdate()->findOrFail($animal->id);
            AccesoAnimal::comprobar($animal, $request, 'agenda');
            AccesoRefugio::exigirPresencia($animal);
            if ($valores['responsable_id'] && ! in_array('agenda', AccesoAnimal::permisos($animal, (int) $valores['responsable_id']), true)) {
                throw ValidationException::withMessages(['responsable_id' => 'La persona asignada necesita permiso de agenda.']);
            }
            if ($registro !== null) {
                $query = $this->consulta($animal->id, $tipo, $registro);
                $antes = (clone $query)->lockForUpdate()->firstOrFail();
                if (! in_array($antes->estado, ['pendiente', 'programada'], true)) {
                    throw ValidationException::withMessages(['estado' => 'Solo se puede editar un evento pendiente.']);
                }
                $query->update($valores);
            } else {
                $antes = null;
                $id = DB::table('agenda')->insertGetId([
                    ...$valores,
                    'animal_id' => $animal->id,
                    'tipo' => $tipo,
                    'estado' => $tipo === 'cita' ? 'programada' : 'pendiente',
                    'created_at' => now(),
                ]);
                $query = $this->consulta($animal->id, $tipo, (string) $id);
            }
            $nuevo = $query->first();
            Auditoria::registrar($animal, $request->user(), $tipo, $nuevo->id, $antes ? 'editar' : 'crear', $antes ? (array) $antes : null, (array) $nuevo);

            return $nuevo;
        });

        return response()->json($this->evento($evento, $animal, $request->user()->id, 'UTC'), $registro ? 200 : 201);
    }

    private function evento(object $registro, Animal $animal, int $usuario, string $zona): array
    {
        $instante = Carbon::parse($registro->instante, 'UTC');
        $propietario = $animal->propietario_id === $usuario;
        $agendaRefugio = $animal->refugio_id !== null && in_array('agenda', AccesoAnimal::permisos($animal, $usuario), true);

        return [
            'clave' => "$registro->tipo:$registro->id",
            'id' => $registro->id,
            'mascota_id' => $registro->animal_id,
            'mascota_nombre' => $animal->nombre,
            'titulo' => $registro->titulo,
            'tipo' => $registro->tipo,
            'fecha' => $instante->copy()->setTimezone($zona)->toDateString(),
            'instante' => $instante->toISOString(),
            'estado' => in_array($registro->estado, ['pendiente', 'programada'], true) && $instante->lt(now())
                ? 'atrasada' : $registro->estado,
            'puede_editar' => $propietario && in_array($registro->estado, self::ABIERTOS, true),
            'puede_resolver' => $propietario || $agendaRefugio
                ? in_array($registro->estado, self::ABIERTOS, true)
                : $registro->tipo === 'tarea' && $registro->estado === 'pendiente'
                    && in_array('agenda', AccesoAnimal::permisos($animal, $usuario), true),
            'datos' => (array) $registro,
        ];
    }

    private function tipo(string $clase): string
    {
        abort_unless(isset(self::TIPOS[$clase]), 404);

        return self::TIPOS[$clase];
    }

    private function consulta(int $animal, string $tipo, string $id): Builder
    {
        return DB::table('agenda')->where(['animal_id' => $animal, 'tipo' => $tipo, 'id' => $id]);
    }
}
