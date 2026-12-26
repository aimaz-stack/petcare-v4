<?php

namespace App\Http\Controllers\Api;

use App\Models\Animal;
use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use App\Support\Auditoria;
use App\Support\Tratamientos;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TratamientoController
{
    private const HORA = 'regex:/^(?:[01]\d|2[0-3]):[0-5]\d$/';

    public function index(Request $request, string $id): JsonResponse
    {
        $animal = AccesoAnimal::contexto($request)->findOrFail($id);

        return response()->json($this->consulta($animal)->latest('id')->get()->map(fn ($t) => Tratamientos::presentar($t)));
    }

    public function store(Request $request, string $id): JsonResponse
    {
        return $this->guardar($request, $id);
    }

    public function update(Request $request, string $id, string $tratamiento): JsonResponse
    {
        return $this->guardar($request, $id, $tratamiento);
    }

    public function cerrar(Request $request, string $id, string $tratamiento): JsonResponse
    {
        $t = DB::transaction(function () use ($request, $id, $tratamiento) {
            $animal = $this->animalPara($request, $id, 'tratamientos');
            $t = $this->consulta($animal, $tratamiento)->firstOrFail();
            $this->abierto($t);
            $datos = $request->validate(['estado' => 'required|in:finalizado,cancelado', 'motivo' => 'required|string|max:1000']);
            Tratamientos::cerrarPauta($t->id);
            $this->consulta($animal, $tratamiento)->update(['estado' => $datos['estado'], 'updated_at' => now()]);
            Auditoria::registrar($animal, $request->user(), 'tratamientos', $t->id, 'cerrar', ['estado' => $t->estado],
                ['estado' => $datos['estado']], $datos['motivo']);

            return $this->consulta($animal, $tratamiento)->firstOrFail();
        });

        return response()->json(Tratamientos::presentar($t));
    }

    public function stock(Request $request, string $id, string $tratamiento): JsonResponse
    {
        $t = DB::transaction(function () use ($request, $id, $tratamiento) {
            $animal = $this->animalPara($request, $id, 'tratamientos');
            $t = $this->consulta($animal, $tratamiento)->firstOrFail();
            $this->abierto($t);
            if ($t->tipo !== 'medicamento') {
                $this->invalido('stock', 'El stock requiere un medicamento.');
            }
            $datos = $request->validate([
                'unidades' => 'required|numeric|decimal:0,3|between:0,999999',
                'aviso' => 'required|boolean',
                'dias_antelacion_aviso' => $request->boolean('aviso') ? 'required|integer|between:0,365' : 'nullable',
            ]);
            $saldo = $this->miles($datos['unidades']);
            $delta = $saldo - ($t->saldo_miles ?? 0);
            $dias = $request->boolean('aviso') ? (int) $datos['dias_antelacion_aviso'] : null;
            $this->consulta($animal, $tratamiento)->update(['saldo_miles' => $saldo, 'dias_antelacion_aviso' => $dias, 'updated_at' => now()]);
            if ($delta !== 0 || $t->saldo_miles === null) {
                $this->movimiento($request, $t->id, $delta, $t->saldo_miles === null ? 'Stock inicial' : ($delta > 0 ? 'Reposición' : 'Ajuste de stock'));
            }
            Auditoria::registrar($animal, $request->user(), 'stock', $t->id, 'actualizar',
                ['saldo' => $t->saldo_miles === null ? null : $t->saldo_miles / 1000], ['saldo' => $saldo / 1000, 'dias_antelacion_aviso' => $dias]);

            return $this->consulta($animal, $tratamiento)->firstOrFail();
        });

        return response()->json(Tratamientos::presentar($t));
    }

    public function dosis(Request $request, string $id, string $tratamiento): JsonResponse
    {
        $animal = AccesoAnimal::contexto($request)->findOrFail($id);
        $t = $this->consulta($animal, $tratamiento)->firstOrFail();
        $datos = $request->validate(['desde' => 'required|date_format:Y-m-d', 'hasta' => 'required|date_format:Y-m-d|after_or_equal:desde']);
        if (CarbonImmutable::parse($datos['desde'])->diffInDays($datos['hasta']) >= 366) {
            $this->invalido('hasta', 'Selecciona un intervalo de hasta 366 días.');
        }

        $dosis = Tratamientos::dosis($t, $datos['desde'], $datos['hasta']);
        if ($animal->refugio_id !== null) {
            $versiones = array_column(Tratamientos::pautas($t->id), 'zona_horaria', 'id');
            $estancia = AccesoRefugio::estancia($animal->id);
            $dosis = array_values(array_filter($dosis, fn ($d) => $d['resolucion'] || $estancia(
                CarbonImmutable::parse($d['fecha_hora_programada'])->setTimezone($versiones[$d['version_tratamiento_id']])->toDateString()
            )));
        }

        return response()->json($dosis);
    }

    public function resolver(Request $request, string $id, string $tratamiento, ?string $resolucion = null): JsonResponse
    {
        $r = DB::transaction(function () use ($request, $id, $tratamiento, $resolucion) {
            $animal = $this->animalPara($request, $id, 'dosis');
            $t = $this->consulta($animal, $tratamiento)->firstOrFail();
            if ($resolucion === null) {
                $this->abierto($t);
            }
            $datos = $request->validate([
                'version_tratamiento_id' => 'required|integer|min:1',
                'fecha_hora_programada' => ['required', 'date', $this->instante()],
                'estado' => 'required|in:administrada,omitida,leida',
                'fecha_hora_real' => ['exclude_unless:estado,administrada', 'required', 'date', $this->instante(), 'before_or_equal:now'],
                'cantidad_real' => 'nullable|numeric|decimal:0,3|between:0.001,999999',
                'unidad_real' => 'nullable|string|max:50',
                'realizado_por_nombre' => 'nullable|string|max:100',
                'observaciones' => 'nullable|string|max:4000',
                'motivo_omision' => 'nullable|string|max:1000',
                'motivo_correccion' => $resolucion === null ? 'exclude' : 'required|string|max:1000',
            ]);
            $programada = Tratamientos::iso($datos['fecha_hora_programada']);
            $pautas = array_column(Tratamientos::pautas($t->id), null, 'id');
            $v = $pautas[$datos['version_tratamiento_id']] ?? null;
            if (! $v) {
                $this->invalido('version_tratamiento_id', 'La pauta no pertenece a este tratamiento.');
            }
            $dia = CarbonImmutable::parse($programada)->setTimezone($v['zona_horaria'])->toDateString();
            if ($resolucion === null && $animal->refugio_id !== null && ! AccesoRefugio::presente($animal, $dia)) {
                $this->invalido('fecha_hora_programada', 'La dosis debe corresponder a una estancia del animal.');
            }
            $coincide = collect(Tratamientos::dosis($t, $dia, $dia, [$v]))->firstWhere('fecha_hora_programada', $programada);
            if (! $coincide || ($coincide['cancelado'] && ! $coincide['resolucion'])) {
                $this->invalido('fecha_hora_programada', 'La dosis no pertenece a una pauta vigente.');
            }
            $clave = [
                'version_tratamiento_id' => $v['id'],
                'fecha_hora_programada' => CarbonImmutable::parse($programada)->utc(),
            ];
            $previa = DB::table('resoluciones_dosis')->where($clave)->first();
            if ($resolucion !== null) {
                abort_unless($previa && $previa->id === (int) $resolucion, 404);
                abort_unless($previa->registrado_por_id === $request->user()->id || AccesoAnimal::puedeAdministrar($animal, $request), 403);
            } elseif ($previa) {
                $this->invalido('fecha_hora_programada', 'La dosis ya está registrada.');
            }
            $administrada = $datos['estado'] === 'administrada';
            $cantidad = $administrada ? ($datos['cantidad_real'] ?? $v['cantidad']) : null;
            $unidad = $administrada ? ($datos['unidad_real'] ?? $v['unidad']) : null;
            if ($t->tipo === 'medicamento' && $administrada && $unidad !== $v['unidad']) {
                $this->invalido('unidad_real', 'Usa la unidad del medicamento.');
            }
            // Una resolución anterior al inventario inicial ya está incluida en ese saldo.
            // Marcar como leída nunca descuenta stock ni marca la dosis como administrada.
            $esLeida = $datos['estado'] === 'leida';
            $descuenta = ! $esLeida && $t->saldo_miles !== null && ($previa === null || $previa->consumo_miles !== null);
            $consumo = $descuenta ? $this->miles($cantidad ?? 0) : null;
            $delta = ($previa?->consumo_miles ?? 0) - ($consumo ?? 0);
            if ($descuenta && $t->saldo_miles + $delta < 0) {
                $this->invalido('cantidad_real', 'No hay stock suficiente para registrar la dosis.');
            }
            $campos = [
                'estado' => $datos['estado'],
                'fecha_hora_real' => $administrada ? CarbonImmutable::parse($datos['fecha_hora_real'])->utc() : null,
                'consumo_miles' => $consumo,
                'datos' => json_encode([
                    'cantidad_real' => $cantidad === null ? null : (string) $cantidad,
                    'unidad_real' => $unidad,
                    'realizado_por_nombre' => $administrada ? ($datos['realizado_por_nombre'] ?? null) : null,
                    'realizado_por_usuario_id' => $administrada && empty($datos['realizado_por_nombre']) ? $request->user()->id : null,
                    'observaciones' => $datos['observaciones'] ?? null,
                    'motivo_omision' => $administrada ? null : ($datos['motivo_omision'] ?? ($esLeida ? 'No administrada (leída)' : null)),
                ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            ];
            if ($previa) {
                $rid = $previa->id;
                DB::table('resoluciones_dosis')->where('id', $rid)->update($campos);
            } else {
                $rid = DB::table('resoluciones_dosis')->insertGetId([...$clave, ...$campos, 'registrado_por_id' => $request->user()->id]);
            }
            if ($descuenta && $delta !== 0) {
                $this->consulta($animal, $tratamiento)->update(['saldo_miles' => $t->saldo_miles + $delta, 'updated_at' => now()]);
                $this->movimiento($request, $t->id, $delta, $previa ? 'Corrección de dosis' : 'Dosis administrada', $rid);
            }
            $nueva = Tratamientos::resolucion(DB::table('resoluciones_dosis')->find($rid));
            Auditoria::registrar($animal, $request->user(), 'dosis', $rid, $previa ? 'corregir' : 'registrar',
                $previa ? Tratamientos::resolucion($previa) : null, $nueva, $datos['motivo_correccion'] ?? null);

            return $nueva;
        });

        return response()->json($r, $resolucion === null ? 201 : 200);
    }

    private function guardar(Request $request, string $id, ?string $tratamiento = null): JsonResponse
    {
        $t = DB::transaction(function () use ($request, $id, $tratamiento) {
            $animal = $this->animalPara($request, $id, 'tratamientos');
            $actual = $tratamiento === null ? null : $this->consulta($animal, $tratamiento)->firstOrFail();
            if ($actual) {
                $this->abierto($actual);
            }
            $datos = $this->validarPauta($request, $actual);
            $medicamento = $datos['tipo'] === 'cuidado' ? null : DB::table('medicamentos')->where('id', $datos['medicamento_id'] ?? null)
                ->where(fn ($q) => $q->whereIn('usuario_id', array_filter([
                    AccesoAnimal::titularCatalogo($request), $animal->propietario_id,
                ]))->orWhere('id', $actual?->medicamento_id))->first();
            if ($datos['tipo'] === 'medicamento' && ! $medicamento) {
                $this->invalido('medicamento_id', 'Selecciona un medicamento disponible en el catálogo.');
            }
            if ($actual?->saldo_miles !== null && $actual->medicamento_id !== $medicamento?->id) {
                $this->invalido('medicamento_id', 'No se puede cambiar el medicamento de un tratamiento con stock.');
            }
            $cabecera = [
                'nombre' => $datos['nombre'], 'tipo' => $datos['tipo'],
                'medicamento_id' => $medicamento?->id, 'updated_at' => now(),
            ];
            if ($actual) {
                $tid = $actual->id;
                $version = 1 + DB::table('pautas_tratamiento')->where('tratamiento_id', $tid)->max('numero_version');
                Tratamientos::cerrarPauta($tid);
                $this->consulta($animal, $tratamiento)->update($cabecera);
            } else {
                $version = 1;
                $tid = DB::table('tratamientos')->insertGetId([
                    ...$cabecera, 'animal_id' => $animal->id, 'creado_por_id' => $request->user()->id, 'created_at' => now(),
                ]);
            }
            $zona = $datos['zona_horaria'] ?? 'UTC';
            $intervalo = $datos['tipo_frecuencia'] === 'cada_horas';
            $pauta = [
                'indicaciones' => $datos['indicaciones'],
                'cantidad' => isset($datos['cantidad']) ? (string) $datos['cantidad'] : null,
                'unidad' => $medicamento?->formato ?? ($datos['unidad'] ?? null),
                'tipo_frecuencia' => $datos['tipo_frecuencia'],
                'horarios' => $intervalo ? null : $datos['horarios'],
                'intervalo_horas' => $intervalo ? (int) $datos['intervalo_horas'] : null,
                'hora_inicio' => $intervalo ? $datos['hora_inicio'] : null,
                'ancla_en' => $intervalo
                    ? Tratamientos::iso(CarbonImmutable::parse($datos['fecha_inicio'].' '.$datos['hora_inicio'], $zona)->toISOString()) : null,
                'dias_semana' => $datos['tipo_frecuencia'] === 'dias_semana' ? array_map('intval', $datos['dias_semana']) : null,
                'prescriptor' => $datos['prescriptor'] ?? null,
                'observaciones' => $datos['observaciones'] ?? null,
                'motivo_cambio' => $datos['motivo_cambio'] ?? null,
            ];
            DB::table('pautas_tratamiento')->insert([
                'tratamiento_id' => $tid, 'numero_version' => $version, 'zona_horaria' => $zona,
                'fecha_inicio' => $datos['fecha_inicio'], 'fecha_fin' => $datos['fecha_fin'] ?? null,
                'vigor_desde_en' => $actual ? now() : CarbonImmutable::parse($datos['fecha_inicio'], $zona)->utc(),
                'datos' => json_encode($pauta, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            ]);
            Auditoria::registrar($animal, $request->user(), 'tratamientos', $tid, $actual ? 'cambiar_pauta' : 'crear',
                null, [...$pauta, 'numero_version' => $version], $pauta['motivo_cambio']);

            return $this->consulta($animal, (string) $tid)->firstOrFail();
        });

        return response()->json(Tratamientos::presentar($t), $tratamiento === null ? 201 : 200);
    }

    private function validarPauta(Request $request, ?object $actual): array
    {
        $tipo = $actual?->tipo ?? $request->input('tipo');
        $frecuencia = $request->input('tipo_frecuencia');
        $entreHoras = $frecuencia === 'cada_horas';
        $datos = $request->validate([
            'nombre' => 'required|string|max:150',
            'tipo' => $actual ? 'exclude' : 'required|in:medicamento,cuidado',
            'medicamento_id' => $tipo === 'medicamento' ? 'required|integer|min:1' : 'exclude',
            'indicaciones' => 'required|string|max:4000',
            'cantidad' => ($tipo === 'medicamento' ? 'required' : 'nullable').'|numeric|decimal:0,3|between:0.001,999999',
            'unidad' => 'nullable|string|max:50',
            'fecha_inicio' => 'required|date_format:Y-m-d',
            'fecha_fin' => 'nullable|date_format:Y-m-d|after_or_equal:fecha_inicio',
            'tipo_frecuencia' => 'required|in:diaria,cada_horas,dias_semana,unica',
            'horarios' => $entreHoras ? 'exclude' : 'required|array|min:1|max:24',
            'horarios.*' => ['distinct', self::HORA],
            'intervalo_horas' => $entreHoras ? 'required|integer|between:1,720' : 'exclude',
            'hora_inicio' => $entreHoras ? ['required', self::HORA] : 'exclude',
            'dias_semana' => $frecuencia === 'dias_semana' ? 'required|array|min:1|max:7' : 'exclude',
            'dias_semana.*' => 'integer|distinct|between:1,7',
            'zona_horaria' => 'nullable|timezone|max:64',
            'prescriptor' => 'nullable|string|max:200',
            'observaciones' => 'nullable|string|max:4000',
            'motivo_cambio' => $actual ? 'required|string|max:1000' : 'exclude',
        ]);
        if ($frecuencia === 'unica' && (count($datos['horarios']) !== 1 || ($datos['fecha_fin'] ?? null) !== $datos['fecha_inicio'])) {
            $this->invalido('horarios', 'Una dosis única necesita un horario y un único día.');
        }

        return [...$datos, 'tipo' => $tipo];
    }

    private function consulta(Animal $animal, ?string $tratamiento = null): Builder
    {
        return DB::table('tratamientos')->where('animal_id', $animal->id)->when($tratamiento !== null, fn ($q) => $q->where('id', $tratamiento));
    }

    private function animalPara(Request $request, string $id, string $permiso): Animal
    {
        $animal = AccesoAnimal::contexto($request)->lockForUpdate()->findOrFail($id);
        AccesoAnimal::comprobar($animal, $request, $permiso);
        AccesoRefugio::exigirPresencia($animal);

        return $animal;
    }

    private function abierto(object $t): void
    {
        if ($t->estado !== 'en_curso') {
            $this->invalido('estado', 'El tratamiento está cerrado.');
        }
    }

    private function movimiento(Request $request, int $id, int $delta, string $motivo, ?int $resolucion = null): void
    {
        DB::table('movimientos_stock')->insert([
            'tratamiento_id' => $id, 'cantidad_miles' => $delta, 'motivo' => $motivo,
            'resolucion_id' => $resolucion, 'autor' => $request->user()->name, 'fecha' => now(),
        ]);
    }

    private function miles(mixed $cantidad): int
    {
        return (int) round((float) $cantidad * 1000);
    }

    private function instante(): string
    {
        return 'regex:/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/';
    }

    private function invalido(string $campo, string $mensaje): never
    {
        throw ValidationException::withMessages([$campo => $mensaje]);
    }
}
