<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class Tratamientos
{
    public static function pautas(int $tratamiento): array
    {
        return DB::table('pautas_tratamiento')->where('tratamiento_id', $tratamiento)->orderBy('numero_version')->get()
            ->map(static fn ($r) => [
                ...json_decode($r->datos, true, flags: JSON_THROW_ON_ERROR),
                'id' => $r->id,
                'numero_version' => $r->numero_version,
                'fecha_inicio' => $r->fecha_inicio,
                'fecha_fin' => $r->fecha_fin,
                'zona_horaria' => $r->zona_horaria,
                'vigor_desde_en' => self::iso($r->vigor_desde_en),
                'vigor_hasta_en' => self::iso($r->vigor_hasta_en),
            ])->all();
    }

    public static function iso(?string $valor): ?string
    {
        return $valor === null ? null : CarbonImmutable::parse($valor, 'UTC')->utc()->format('Y-m-d\TH:i:s.v\Z');
    }

    public static function resolucion(object $r): array
    {
        return [
            ...json_decode($r->datos, true, flags: JSON_THROW_ON_ERROR),
            'id' => $r->id,
            'registrado_por_id' => $r->registrado_por_id,
            'estado' => $r->estado,
            'fecha_hora_real' => self::iso($r->fecha_hora_real),
        ];
    }

    public static function dosis(object $t, string $desde, string $hasta, ?array $pautas = null): array
    {
        $pautas ??= self::pautas($t->id);
        $resoluciones = DB::table('resoluciones_dosis')->whereIn('version_tratamiento_id', array_column($pautas, 'id'))
            ->whereBetween('fecha_hora_programada', [
                CarbonImmutable::parse($desde, 'UTC')->subDay(),
                CarbonImmutable::parse($hasta, 'UTC')->addDays(2),
            ])->get()->keyBy(fn ($r) => $r->version_tratamiento_id.':'.self::iso($r->fecha_hora_programada));
        $ultimasResueltas = $resoluciones->groupBy('version_tratamiento_id')->map(
            fn ($filas) => $filas->max('fecha_hora_programada')
        );
        $ahora = self::iso(now()->toISOString());
        $resultado = [];
        foreach ($pautas as $v) {
            foreach (self::instantes($v, $desde, $hasta, $ultimasResueltas->get($v['id'])) as $f) {
                $clave = $v['id'].':'.$f;
                $resolucion = $resoluciones->get($clave);
                $fuera = $v['vigor_hasta_en'] !== null && $f >= $v['vigor_hasta_en'];
                if ($f < $v['vigor_desde_en'] || ($fuera && ! $resolucion)) {
                    continue;
                }
                $cerrado = $t->estado !== 'en_curso';
                $resultado[] = [
                    'tratamiento_id' => $t->id,
                    'version_tratamiento_id' => $v['id'],
                    'dosis_clave' => $t->id.':'.$clave,
                    'fecha_hora_programada' => $f,
                    'estado' => $resolucion?->estado ?? ($cerrado ? 'sin_registrar_al_cierre' : ($f < $ahora ? 'atrasada' : 'pendiente')),
                    'nombre' => $t->nombre,
                    'cantidad' => $v['cantidad'],
                    'unidad' => $v['unidad'],
                    'resolucion' => $resolucion ? self::resolucion($resolucion) : null,
                    'cancelado' => $fuera || ($cerrado && ! $resolucion),
                ];
            }
        }
        usort($resultado, fn ($a, $b) => [$a['fecha_hora_programada'], $a['version_tratamiento_id']] <=> [$b['fecha_hora_programada'], $b['version_tratamiento_id']]);

        return $resultado;
    }

    private static function instantes(array $v, string $desde, string $hasta, ?string $ultimaResuelta): \Generator
    {
        $zona = $v['zona_horaria'];
        $inicio = max($desde, $v['fecha_inicio'], CarbonImmutable::parse($v['vigor_desde_en'])->setTimezone($zona)->toDateString());
        $fin = min($hasta, $v['fecha_fin'] ?? $hasta);
        if ($v['vigor_hasta_en']) {
            $finVigente = CarbonImmutable::parse($v['vigor_hasta_en'])->setTimezone($zona)->toDateString();
            $finResuelto = $ultimaResuelta ? CarbonImmutable::parse($ultimaResuelta, 'UTC')->setTimezone($zona)->toDateString() : $finVigente;
            $fin = min($fin, max($finVigente, $finResuelto));
        }
        if ($inicio > $fin) {
            return;
        }
        $dia = CarbonImmutable::parse($inicio, $zona);
        if ($v['tipo_frecuencia'] === 'cada_horas') {
            $paso = $v['intervalo_horas'] * 3600;
            $ancla = CarbonImmutable::parse($v['ancla_en'])->timestamp;
            $n = $ancla + max(0, (int) ceil(($dia->timestamp - $ancla) / $paso)) * $paso;
            $limite = CarbonImmutable::parse($fin, $zona)->addDay()->timestamp;
            for (; $n < $limite; $n += $paso) {
                yield self::iso(CarbonImmutable::createFromTimestampUTC($n)->toISOString());
            }

            return;
        }
        // Iterar fechas civiles, sin arrastrar la hora de un salto de horario de verano.
        for ($d = CarbonImmutable::parse($inicio, 'UTC'); $d->toDateString() <= $fin; $d = $d->addDay()) {
            if ($v['tipo_frecuencia'] === 'dias_semana' && ! in_array($d->isoWeekday(), $v['dias_semana'], true)) {
                continue;
            }
            foreach ($v['horarios'] as $hora) {
                yield self::iso(CarbonImmutable::parse($d->toDateString().' '.$hora, $zona)->toISOString());
            }
        }
    }

    public static function resumenStock(object $t, array $v): ?array
    {
        if ($t->saldo_miles === null) {
            return null;
        }
        $saldo = $t->saldo_miles / 1000;
        $hoy = CarbonImmutable::now($v['zona_horaria'])->toDateString();
        $desde = max($hoy, $v['fecha_inicio']);
        $cantidad = (float) $v['cantidad'];
        $tomasDia = match ($v['tipo_frecuencia']) {
            'cada_horas' => 24 / $v['intervalo_horas'],
            'dias_semana' => count($v['horarios']) * count($v['dias_semana']) / 7,
            default => count($v['horarios']),
        };
        $estimacion = null;
        if ($t->estado === 'en_curso' && $cantidad > 0) {
            $dias = $v['tipo_frecuencia'] === 'unica'
                ? ($saldo < $cantidad ? 0 : INF)
                : floor($saldo / ($cantidad * $tomasDia));
            if ($dias <= 3660) {
                $agotamiento = CarbonImmutable::parse($desde)->addDays((int) $dias)->toDateString();
                if (! $v['fecha_fin'] || $agotamiento <= $v['fecha_fin']) {
                    $estimacion = $agotamiento;
                }
            }
        }
        $aviso = $estimacion && $t->dias_antelacion_aviso !== null
            ? CarbonImmutable::parse($estimacion)->subDays($t->dias_antelacion_aviso)->toDateString()
            : null;

        return [
            'unidades_disponibles' => $saldo,
            'fecha_agotamiento_estimada' => $estimacion,
            'fecha_aviso' => $aviso,
            'alerta' => $aviso !== null && $aviso <= $hoy,
        ];
    }

    public static function presentar(object $t, bool $detallado = true): array
    {
        $versiones = self::pautas($t->id);
        $actual = end($versiones);
        $stock = $t->saldo_miles === null ? null : [
            'dias_antelacion_aviso' => $t->dias_antelacion_aviso,
            'movimientos' => $detallado ? DB::table('movimientos_stock')->where('tratamiento_id', $t->id)->orderBy('id')->get()->map(
                fn ($m) => ['id' => $m->id, 'cantidad' => $m->cantidad_miles / 1000, 'fecha' => self::iso($m->fecha),
                    'motivo' => $m->motivo, 'autor' => $m->autor, 'resolucion_id' => $m->resolucion_id]
            )->all() : [],
        ];
        $medicamento = $t->medicamento_id === null ? null : DB::table('medicamentos')->where('id', $t->medicamento_id)
            ->first(['id', 'nombre', 'principio_activo', 'formato', 'unidades_por_envase']);
        if ($medicamento?->unidades_por_envase !== null) {
            $medicamento->unidades_por_envase = (float) $medicamento->unidades_por_envase;
        }
        $ultima = DB::table('resoluciones_dosis')->whereIn('version_tratamiento_id', array_column($versiones, 'id'))
            ->where('estado', 'administrada')->max('fecha_hora_real');
        $leidas = DB::table('resoluciones_dosis')
            ->whereIn('version_tratamiento_id', array_column($versiones, 'id'))
            ->where('estado', 'leida')
            ->count();
        $atrasadas = [];
        if ($detallado && $t->estado === 'en_curso') {
            $hoy = CarbonImmutable::now($actual['zona_horaria'])->startOfDay();
            $atrasadas = array_values(array_filter(self::dosis($t, $hoy->subDays(365)->toDateString(), $hoy->toDateString(), $versiones),
                fn ($d) => $d['estado'] === 'atrasada'));
            if ($t->tipo === 'cuidado') {
                $atrasadas = array_slice($atrasadas, -1);
            }
        }

        return [
            'id' => $t->id,
            'mascota_id' => $t->animal_id,
            'nombre' => $t->nombre,
            'tipo' => $t->tipo,
            'estado' => $t->estado,
            'creado_por_id' => $t->creado_por_id,
            'version_actual' => $actual,
            'versiones' => $versiones,
            'medicamento_id' => $t->medicamento_id,
            'medicamento' => $medicamento,
            ...($stock === null ? [] : ['stock' => $stock, 'resumen_stock' => self::resumenStock($t, $actual)]),
            'ultima_toma_en' => self::iso($ultima),
            'dosis_atrasadas_cantidad' => count($atrasadas),
            'dosis_atrasadas_leidas_cantidad' => $leidas,
            'dosis_atrasadas_desde' => $atrasadas[0]['fecha_hora_programada'] ?? null,
        ];
    }

    public static function cerrarPauta(int $tratamiento): void
    {
        DB::table('pautas_tratamiento')->where('tratamiento_id', $tratamiento)->whereNull('vigor_hasta_en')
            ->update(['vigor_hasta_en' => now()]);
    }
}
