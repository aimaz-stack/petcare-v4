<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InvitacionMascota extends Model
{
    public $timestamps = false;

    protected $table = 'invitaciones_mascota';

    protected $hidden = ['codigo_hash'];

    protected $fillable = ['animal_id', 'creado_por_id', 'codigo_hash', 'permisos', 'caduca_en', 'usado_en', 'cancelado_en'];

    protected function casts(): array
    {
        return [
            'permisos' => 'array',
            'caduca_en' => 'datetime',
            'usado_en' => 'datetime',
            'cancelado_en' => 'datetime',
        ];
    }
}
