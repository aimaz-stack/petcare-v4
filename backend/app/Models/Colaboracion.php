<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Colaboracion extends Model
{
    use SoftDeletes;

    protected $table = 'colaboraciones';

    protected $fillable = ['usuario_id', 'permisos'];

    protected function casts(): array
    {
        return ['permisos' => 'array'];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class);
    }
}
