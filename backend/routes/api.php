<?php

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('estado', function () {
    try {
        $disponible = DB::connection()->getSchemaBuilder()->hasTable('animales');
    } catch (QueryException) {
        $disponible = false;
    }

    return [
        'aplicacion' => config('app.name'),
        'estado' => $disponible ? 'disponible' : 'pendiente',
        'base_de_datos_habilitada' => $disponible,
    ];
});
