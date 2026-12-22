<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\RegistroSanitarioResource;
use App\Models\RegistroSanitario;
use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use App\Support\Auditoria;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class HistorialController
{
    private const CAMPOS = [
        'consultas' => ['fecha_consulta', 'motivo'],
        'vacunas' => ['fecha_administracion', 'nombre'],
        'desparasitaciones' => ['fecha_aplicacion', 'producto'],
        'alergias' => ['fecha_deteccion', 'alergeno'],
        'pesos' => ['fecha_peso', 'peso_kg'],
        'otros' => ['fecha_otro', 'comentario'],
        'archivos' => ['fecha_archivo', 'titulo_archivo'],
    ];

    public function index(Request $request, string $id): JsonResponse
    {
        $tipo = $request->validate(['tipo' => 'nullable|in:'.implode(',', array_keys(self::CAMPOS))])['tipo'] ?? null;
        $animal = AccesoAnimal::contexto($request)->findOrFail($id);
        $animal->setRelation('miColaboracion', $animal->colaboraciones()->where('usuario_id', $request->user()->id)->first());
        $registros = $animal->historial()->with('autor')->when($tipo, fn ($q) => $q->where('clase', $tipo))
            ->orderByRaw('CASE WHEN fecha IS NULL THEN 1 ELSE 0 END')->orderByDesc('fecha')->latest('id')->get();
        $registros->each(fn ($registro) => $registro->setRelation('animal', $animal));

        return response()->json(RegistroSanitarioResource::collection($registros));
    }

    public function store(Request $request, string $id, string $tipo): JsonResponse
    {
        return $this->guardar($request, $id, $tipo);
    }

    public function update(Request $request, string $id, string $tipo, string $registro): JsonResponse
    {
        return $this->guardar($request, $id, $tipo, $registro);
    }

    public function siguiente(Request $request, string $id, string $tipo, string $registro): JsonResponse
    {
        abort_unless(in_array($tipo, ['vacunas', 'desparasitaciones'], true), 404);

        return $this->guardar($request, $id, $tipo, $registro, true);
    }

    public function destroy(Request $request, string $id, string $tipo, string $registro): Response
    {
        DB::transaction(function () use ($request, $id, $tipo, $registro) {
            $animal = AccesoAnimal::visibles($request)->lockForUpdate()->findOrFail($id);
            AccesoAnimal::comprobar($animal, $request, 'historial');
            $fila = $animal->historial()->where('clase', $tipo)->findOrFail($registro);
            $motivo = $request->validate(['motivo_correccion' => 'required|string|max:1000'])['motivo_correccion'];
            $fila->delete();
            if ($tipo === 'pesos') {
                $animal->actualizarPesoDesdeHistorial();
            }
            Auditoria::registrar($animal, $request->user(), $tipo, $fila->id, 'eliminar', $this->sinRuta($fila), null, $motivo);
        });

        return response()->noContent();
    }

    public function archivo(Request $request, string $id, string $registro): StreamedResponse
    {
        $animal = AccesoAnimal::visibles($request)->findOrFail($id);
        $datos = $animal->historial()->where('clase', 'archivos')->findOrFail($registro)->datos;
        $ruta = $datos['archivo_ruta'] ?? null;
        abort_unless($ruta && Storage::disk('local')->exists($ruta), 404);

        return Storage::disk('local')->download($ruta, $datos['archivo_nombre'], [
            'Content-Type' => $datos['archivo_tipo'],
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function guardar(Request $request, string $id, string $tipo, ?string $registro = null, bool $siguiente = false): JsonResponse
    {
        abort_unless(isset(self::CAMPOS[$tipo]), 404);
        $editando = $registro !== null && ! $siguiente;
        $rutaNueva = null;
        $rutaVieja = null;
        try {
            $fila = DB::transaction(function () use ($request, $id, $tipo, $registro, $siguiente, $editando, &$rutaNueva, &$rutaVieja) {
                $animal = AccesoAnimal::contexto($request)->lockForUpdate()->findOrFail($id);
                AccesoAnimal::comprobar($animal, $request, 'historial');
                AccesoRefugio::exigirPresencia($animal);
                $previo = $registro ? $animal->historial()->where('clase', $tipo)->findOrFail($registro) : null;
                if ($siguiente && ($previo->prevision_atendida_en || ! ($previo->datos['proxima_dosis_fecha'] ?? $previo->datos['proxima_aplicacion_fecha'] ?? null))) {
                    throw ValidationException::withMessages(['fecha' => 'Esta previsión ya está atendida o no existe.']);
                }

                $datos = $this->validar($request, $tipo, $editando);
                $motivo = Arr::pull($datos, 'motivo_correccion');
                if ($tipo === 'archivos') {
                    $nuevo = Arr::pull($datos, 'archivo_url');
                    $existente = $previo?->datos['archivo_ruta'] ?? null;
                    if ($existente && ($nuevo === null || $nuevo === route('historial.archivo', ['id' => $id, 'registro' => $registro], false))) {
                        $datos = [...$datos, ...Arr::only($previo->datos, ['archivo_ruta', 'archivo_nombre', 'archivo_tipo'])];
                    } else {
                        $datos = [...$datos, ...$this->guardarArchivo($nuevo, $datos['archivo_nombre'] ?? '')];
                        $rutaNueva = $datos['archivo_ruta'];
                        $rutaVieja = $existente;
                    }
                }

                [$campoFecha, $campoTitulo] = self::CAMPOS[$tipo];
                $fecha = $datos[$campoFecha] ?? null;
                $titulo = (string) $datos[$campoTitulo];
                if ($tipo === 'pesos') {
                    $datos['peso_kg'] = (float) $datos['peso_kg'];
                    $titulo = $datos['peso_kg'].' kg';
                } elseif ($tipo === 'otros') {
                    $titulo = Str::limit($titulo, 80, '…');
                }
                if ($siguiente && $fecha < $previo->fecha) {
                    throw ValidationException::withMessages([$campoFecha => 'La administración no puede ser anterior a la del registro previo.']);
                }
                $antes = $editando ? $this->sinRuta($previo) : null;
                $valores = ['clase' => $tipo, 'titulo' => $titulo, 'fecha' => $fecha, 'datos' => $datos];
                if ($editando) {
                    $previo->update($valores);
                    $fila = $previo;
                } else {
                    $fila = $animal->historial()->create([...$valores, 'creado_por_id' => $request->user()->id]);
                    if ($siguiente) {
                        $previo->update(['prevision_atendida_en' => now()]);
                    }
                }
                if ($tipo === 'pesos') {
                    $animal->actualizarPesoDesdeHistorial();
                }
                Auditoria::registrar($animal, $request->user(), $tipo, $fila->id, $editando ? 'corregir' : 'crear', $antes, $this->sinRuta($fila), $motivo);

                return $fila->load('autor');
            });
        } catch (\Throwable $error) {
            if ($rutaNueva) {
                Storage::disk('local')->delete($rutaNueva);
            }
            throw $error;
        }
        if ($rutaVieja) {
            Storage::disk('local')->delete($rutaVieja);
        }

        return response()->json(new RegistroSanitarioResource($fila), $editando ? 200 : 201);
    }

    private function validar(Request $request, string $tipo, bool $editando): array
    {
        [$fecha, $titulo] = self::CAMPOS[$tipo];
        $reglas = [
            $fecha => ($tipo === 'alergias' ? 'nullable' : 'required').'|date_format:Y-m-d|before_or_equal:today',
            $titulo => match ($tipo) {
                'pesos' => 'required|numeric|between:0.001,9999|decimal:0,3',
                'otros' => 'required|string|max:2000',
                'consultas' => 'required|string|max:500',
                default => 'required|string|max:150',
            },
            ...match ($tipo) {
                'consultas' => ['clinica_veterinario' => 'nullable|string|max:200'],
                'vacunas' => [
                    'clinica_veterinario' => 'nullable|string|max:200',
                    'numero_lote' => 'nullable|string|max:100',
                    'proxima_dosis_fecha' => 'nullable|date_format:Y-m-d|after:'.$fecha,
                ],
                'desparasitaciones' => [
                    'tipo' => 'required|in:interna,externa,ambas',
                    'proxima_aplicacion_fecha' => 'nullable|date_format:Y-m-d|after:'.$fecha,
                ],
                'alergias' => [
                    'tipo' => 'nullable|string|max:100',
                    'sintomas' => 'nullable|string|max:4000',
                    'gravedad' => 'nullable|in:leve,moderada,grave',
                ],
                'archivos' => [
                    'archivo_nombre' => 'nullable|string|max:200',
                    'archivo_url' => 'nullable|string|max:2796240',
                ],
                default => [],
            },
        ];
        if (! in_array($tipo, ['pesos', 'otros'], true)) {
            $reglas['observaciones'] = 'nullable|string|max:4000';
        }
        if ($editando) {
            $reglas['motivo_correccion'] = 'required|string|max:1000';
        }

        return $request->validate($reglas);
    }

    private function guardarArchivo(?string $url, string $nombre): array
    {
        $mime = ['application/pdf' => 'pdf', 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        $bytes = $url && preg_match('~^data:(application/pdf|image/(?:jpeg|png|webp));base64,~', $url, $m)
            ? base64_decode(substr($url, strlen($m[0])), true)
            : false;
        if (! $bytes || strlen($bytes) > 2 * 1024 * 1024 || ! $nombre
            || (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes) !== $m[1]) {
            throw ValidationException::withMessages(['archivo' => 'Adjunta un PDF, JPG, PNG o WebP de hasta 2 MB.']);
        }
        $ruta = 'historial/'.Str::uuid().'.'.$mime[$m[1]];
        abort_unless(Storage::disk('local')->put($ruta, $bytes), 503, 'No se ha podido guardar el archivo.');

        return [
            'archivo_ruta' => $ruta,
            'archivo_tipo' => $m[1],
            'archivo_nombre' => basename(str_replace('\\', '/', preg_replace('/[\x00-\x1F\x7F]/', '', $nombre))),
        ];
    }

    private function sinRuta(RegistroSanitario $fila): array
    {
        return [...$fila->attributesToArray(), 'datos' => Arr::except($fila->datos, 'archivo_ruta')];
    }
}
