<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class RegistroSanitario extends Model
{
    use SoftDeletes;

    protected $table = 'registros_sanitarios';

    protected $fillable = ['animal_id', 'creado_por_id', 'clase', 'titulo', 'fecha', 'datos', 'prevision_atendida_en'];

    protected function casts(): array
    {
        return [
            'datos' => 'array',
            'prevision_atendida_en' => 'datetime',
        ];
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creado_por_id');
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
