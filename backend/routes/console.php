<?php

use App\Support\LimpiezaPapelera;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('petcare:limpiar-papelera', function (LimpiezaPapelera $limpieza) {
    $this->info('Fichas caducadas eliminadas: '.$limpieza->ejecutar());
})->purpose('Elimina las fichas y colaboraciones que llevan más de 30 días en papelera.');

Schedule::command('petcare:limpiar-papelera')->daily()->withoutOverlapping();
