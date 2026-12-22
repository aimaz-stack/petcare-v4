<?php

namespace App\Http\Resources;

use App\Support\AccesoAnimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;

class RegistroSanitarioResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            ...Arr::except($this->datos, 'archivo_ruta'),
            'id' => $this->id,
            'mascota_id' => $this->animal_id,
            'clase' => $this->clase,
            'titulo' => $this->titulo,
            'fecha' => $this->fecha,
            'creado_por_id' => $this->creado_por_id,
            'autor' => $this->autor?->name ?? 'Cuenta eliminada',
            'puede_editar' => in_array('historial', AccesoAnimal::permisos($this->animal, $request->user()->id), true),
            'prevision_atendida_en' => $this->prevision_atendida_en?->toISOString(),
            ...(! empty($this->datos['archivo_ruta']) ? [
                'archivo_url' => route('historial.archivo', ['id' => $this->animal_id, 'registro' => $this->id], false),
            ] : []),
        ];
    }
}
