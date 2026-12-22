<?php

namespace App\Http\Resources;

use App\Support\AccesoAnimal;
use App\Support\AccesoRefugio;
use App\Support\Tratamientos;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

class MascotaResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $usuario = $request->user()->id;

        return [
            ...$this->resource->only([
                'id', 'nombre', 'especie_id', 'otra_especie', 'propietario_id',
                'sexo', 'anio_nacimiento', 'mes_nacimiento', 'dia_nacimiento',
                'peso_actual_kg', 'esterilizacion', 'microchip', 'color_caracteristicas',
                'observaciones', 'raza_id', 'condiciones_cronicas', 'clinica_habitual',
                'telefono_clinica',
            ]),
            'especie' => $this->especie->only(['id', 'nombre', 'codigo']),
            'propietario_id' => $this->propietario_id ?? AccesoRefugio::contexto($request)?->gestor_id,
            'raza' => $this->raza?->nombre,
            'permiso' => AccesoAnimal::puedeAdministrar($this->resource, $request) ? 'propietario' : 'ayudante',
            'permisos' => AccesoAnimal::permisos($this->resource, $usuario),
            'alerta_stock' => DB::table('tratamientos')->where(['animal_id' => $this->id, 'estado' => 'en_curso'])
                ->whereNotNull('saldo_miles')->get()->contains(function ($t) {
                    $pautas = Tratamientos::pautas($t->id);

                    return $t->saldo_miles === 0 || Tratamientos::resumenStock($t, end($pautas))['alerta'];
                }),
            'numero_propietarios' => 1,
            'foto_url' => $this->fotografia_ruta ? route('mascotas.fotografia', ['id' => $this->id], false) : null,
            'precision_nacimiento' => match (true) {
                $this->dia_nacimiento !== null => 'exacta',
                $this->mes_nacimiento !== null => 'mes_anio',
                $this->anio_nacimiento !== null => 'anio',
                default => 'desconocida',
            },
            'eliminado_en' => $this->deleted_at?->toISOString(),
            'restaurable' => $this->trashed() && $this->deleted_at->gte(now()->subDays(30)),
        ];
    }
}
