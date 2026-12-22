<?php

namespace App\Http\Requests;

use App\Models\Animal;
use App\Support\AccesoAnimal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MascotaRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->isMethod('POST') && $this->is('api/refugio/*') && ! $this->has('esterilizacion')) {
            $this->merge(['esterilizacion' => 'desconocido']);
        }
    }

    public function rules(): array
    {
        $presencia = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            'nombre' => [$presencia, 'required', 'string', 'max:30'],
            'especie_id' => [$presencia, 'required', 'integer', 'min:1'],
            'raza_id' => ['nullable', 'integer', 'min:1'],
            'otra_especie' => ['nullable', 'string', 'max:80'],
            'sexo' => ['nullable', Rule::in(['macho', 'hembra', 'desconocido'])],
            'anio_nacimiento' => ['nullable', 'integer', 'between:1950,'.now()->year],
            'mes_nacimiento' => ['nullable', 'integer', 'between:1,12'],
            'dia_nacimiento' => ['nullable', 'integer', 'between:1,31'],
            'peso_actual_kg' => ['nullable', 'numeric', 'between:0.001,9999', 'decimal:0,3'],
            'esterilizacion' => [$presencia, 'required', Rule::in(['si', 'no', 'desconocido'])],
            'microchip' => ['nullable', 'string', 'max:30'],
            'color_caracteristicas' => ['nullable', 'string', 'max:150'],
            'observaciones' => ['nullable', 'string', 'max:1000'],
            'condiciones_cronicas' => ['nullable', 'string', 'max:500'],
            'clinica_habitual' => ['nullable', 'string', 'max:150'],
            'telefono_clinica' => ['nullable', 'string', 'max:25'],
        ];
    }

    public function ficha(Animal $animal): array
    {
        $datos = $this->validated();
        foreach (['especie_id', 'raza_id', 'anio_nacimiento', 'mes_nacimiento', 'dia_nacimiento'] as $campo) {
            if (isset($datos[$campo])) {
                $datos[$campo] = (int) $datos[$campo];
            }
        }

        $actual = fn (string $campo) => array_key_exists($campo, $datos) ? $datos[$campo] : $animal->$campo;
        $especieId = $actual('especie_id');
        $usuario = AccesoAnimal::titularCatalogo($this);
        $especie = DB::table('especies')->where('id', $especieId)
            ->where(fn ($q) => $q->whereNull('usuario_id')->orWhere('usuario_id', $usuario))->first();
        if (! $especie) {
            throw ValidationException::withMessages(['especie_id' => 'Selecciona una especie disponible.']);
        }
        if ($especie->codigo === 'otra' && ! $actual('otra_especie')) {
            throw ValidationException::withMessages(['otra_especie' => 'Indica el nombre de la especie.']);
        }
        if ($especie->codigo !== 'otra') {
            $datos['otra_especie'] = null;
        }

        if ($especieId !== $animal->especie_id && ! array_key_exists('raza_id', $datos)) {
            $datos['raza_id'] = null;
        }
        $raza = $actual('raza_id');
        if ($raza !== null && ! DB::table('razas')->where(['id' => $raza, 'especie_id' => $especieId])
            ->where(fn ($q) => $q->whereNull('usuario_id')->orWhere('usuario_id', $usuario))->exists()) {
            throw ValidationException::withMessages(['raza_id' => 'La raza no está disponible para esta especie.']);
        }

        $anio = $actual('anio_nacimiento');
        $mes = $actual('mes_nacimiento');
        $dia = $actual('dia_nacimiento');
        if (($mes !== null && $anio === null) || ($dia !== null && ($mes === null || ! checkdate($mes, $dia, $anio)))
            || ($anio !== null && sprintf('%04d-%02d-%02d', $anio, $mes ?? 1, $dia ?? 1) > today()->toDateString())) {
            throw ValidationException::withMessages(['dia_nacimiento' => 'Indica una fecha de nacimiento válida que no sea futura.']);
        }

        return $datos;
    }
}
