<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Animal extends Model
{
    use SoftDeletes;

    protected $table = 'animales';

    protected $fillable = [
        'nombre', 'especie_id', 'raza_id', 'otra_especie', 'sexo',
        'anio_nacimiento', 'mes_nacimiento', 'dia_nacimiento', 'peso_actual_kg',
        'esterilizacion', 'microchip', 'color_caracteristicas', 'observaciones',
        'condiciones_cronicas', 'clinica_habitual', 'telefono_clinica',
    ];

    protected function casts(): array
    {
        return ['peso_actual_kg' => 'decimal:3'];
    }

    public function especie(): BelongsTo
    {
        return $this->belongsTo(Especie::class);
    }

    public function raza(): BelongsTo
    {
        return $this->belongsTo(Raza::class);
    }

    public function historial(): HasMany
    {
        return $this->hasMany(RegistroSanitario::class);
    }

    public function colaboraciones(): HasMany
    {
        return $this->hasMany(Colaboracion::class);
    }

    public function propietario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'propietario_id');
    }

    public function actualizarPesoDesdeHistorial(): void
    {
        $ultimo = $this->historial()->where('clase', 'pesos')->orderByDesc('fecha')->latest('id')->first();
        $this->peso_actual_kg = $ultimo?->datos['peso_kg'];
        $this->save();
    }
}
