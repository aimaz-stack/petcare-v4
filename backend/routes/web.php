<?php

use App\Http\Controllers\Api\AgendaController;
use App\Http\Controllers\Api\CatalogoController;
use App\Http\Controllers\Api\ColaboracionController;
use App\Http\Controllers\Api\CuentaController;
use App\Http\Controllers\Api\EquipoRefugioController;
use App\Http\Controllers\Api\ExportacionController;
use App\Http\Controllers\Api\FotografiaController;
use App\Http\Controllers\Api\HistorialController;
use App\Http\Controllers\Api\MascotaController;
use App\Http\Controllers\Api\RefugioController;
use App\Http\Controllers\Api\SesionController;
use App\Http\Controllers\Api\TratamientoController;
use Illuminate\Support\Facades\Route;

$rutasTratamientos = static function (): void {
    Route::get('/', 'index');
    Route::post('/', 'store');
    Route::patch('{tratamiento}', 'update');
    Route::post('{tratamiento}/cerrar', 'cerrar');
    Route::post('{tratamiento}/stock', 'stock');
    Route::get('{tratamiento}/dosis', 'dosis');
    Route::post('{tratamiento}/dosis', 'resolver');
    Route::patch('{tratamiento}/dosis/{resolucion}', 'resolver');
};

// Angular y Laravel comparten origen mediante proxy. El grupo web aplica
// sesiones y CSRF a todas las escrituras, también a registro e inicio de sesión.
Route::prefix('api')->group(function () use ($rutasTratamientos) {
    Route::pattern('id', '[0-9]{1,18}');
    Route::pattern('registro', '[0-9]{1,18}');
    Route::pattern('usuario', '[0-9]{1,18}');
    Route::pattern('tratamiento', '[0-9]{1,18}');
    Route::pattern('resolucion', '[0-9]{1,18}');
    Route::post('registro', [SesionController::class, 'registro'])->middleware('throttle:10,1');
    Route::post('inicio-sesion', [SesionController::class, 'inicio'])->middleware('throttle:10,1');

    Route::middleware('auth:sanctum')->group(function () use ($rutasTratamientos) {
        Route::get('yo', [SesionController::class, 'yo']);
        Route::get('yo/exportacion', ExportacionController::class)->middleware('throttle:5,1');
        Route::patch('yo', [CuentaController::class, 'perfil']);
        Route::delete('yo', [CuentaController::class, 'eliminar']);
        Route::post('contrasena', [CuentaController::class, 'contrasena']);
        Route::post('cierre-sesion', [SesionController::class, 'cierre']);
        Route::get('especies', [CatalogoController::class, 'especies']);
        Route::post('especies', [CatalogoController::class, 'crearEspecie']);
        Route::get('razas', [CatalogoController::class, 'razas']);
        Route::post('razas', [CatalogoController::class, 'crearRaza']);
        Route::get('medicamentos', [CatalogoController::class, 'medicamentos']);
        Route::post('medicamentos', [CatalogoController::class, 'crearMedicamento']);

        Route::get('papelera', [MascotaController::class, 'papelera']);
        Route::get('papelera/colaboraciones', [ColaboracionController::class, 'papelera']);
        Route::post('compartir/consultar', [ColaboracionController::class, 'consultar'])->middleware('throttle:15,1');
        Route::post('compartir/aceptar', [ColaboracionController::class, 'aceptar'])->middleware('throttle:15,1');
        Route::get('mascotas/{id}/codigos', [ColaboracionController::class, 'codigos']);
        Route::post('mascotas/{id}/codigos', [ColaboracionController::class, 'generar'])->middleware('throttle:15,1');
        Route::delete('mascotas/{id}/codigos/{registro}', [ColaboracionController::class, 'cancelar']);
        Route::get('mascotas/{id}/colaboradores', [ColaboracionController::class, 'index']);
        Route::patch('mascotas/{id}/colaboradores/{usuario}', [ColaboracionController::class, 'editar']);
        Route::delete('mascotas/{id}/colaboradores/{usuario}', [ColaboracionController::class, 'retirar']);
        Route::post('mascotas/{id}/colaboradores/{usuario}/restaurar', [ColaboracionController::class, 'restaurar']);
        Route::post('mascotas/{id}/restaurar', [MascotaController::class, 'restaurar']);
        Route::get('mascotas/{id}/auditoria', [MascotaController::class, 'auditoria']);
        Route::get('mascotas/{id}/contactos-emergencia', [MascotaController::class, 'contactos']);
        Route::get('mascotas/{id}/fotografia', [FotografiaController::class, 'show'])->name('mascotas.fotografia');
        Route::post('mascotas/{id}/fotografia', [FotografiaController::class, 'store']);
        Route::delete('mascotas/{id}/fotografia', [FotografiaController::class, 'destroy']);
        Route::get('mascotas/{id}/historial', [HistorialController::class, 'index']);
        Route::get('mascotas/{id}/historial/archivos/{registro}/descargar', [HistorialController::class, 'archivo'])->name('historial.archivo');
        Route::post('mascotas/{id}/historial/{tipo}', [HistorialController::class, 'store']);
        Route::patch('mascotas/{id}/historial/{tipo}/{registro}', [HistorialController::class, 'update']);
        Route::delete('mascotas/{id}/historial/{tipo}/{registro}', [HistorialController::class, 'destroy']);
        Route::post('mascotas/{id}/historial/{tipo}/{registro}/siguiente', [HistorialController::class, 'siguiente']);
        Route::prefix('mascotas/{id}/tratamientos')->controller(TratamientoController::class)->group($rutasTratamientos);
        Route::get('calendario', [AgendaController::class, 'index']);
        Route::get('estadisticas', [AgendaController::class, 'estadisticas']);
        Route::post('mascotas/{id}/agenda/{clase}', [AgendaController::class, 'store']);
        Route::patch('mascotas/{id}/agenda/{clase}/{registro}', [AgendaController::class, 'update']);
        Route::delete('mascotas/{id}/agenda/{clase}/{registro}', [AgendaController::class, 'destroy']);
        Route::post('mascotas/{id}/agenda/{clase}/{registro}/resolver', [AgendaController::class, 'resolver']);
        Route::apiResource('mascotas', MascotaController::class)
            ->only(['index', 'store', 'show', 'update', 'destroy'])
            ->parameters(['mascotas' => 'id']);

        Route::prefix('refugio')->group(function () use ($rutasTratamientos) {
            Route::get('/', [RefugioController::class, 'index']);
            Route::get('agenda', [AgendaController::class, 'index']);
            Route::get('cuidadores', [EquipoRefugioController::class, 'index']);
            Route::patch('cuidadores/{usuario}', [EquipoRefugioController::class, 'update']);
            Route::delete('cuidadores/{usuario}', [EquipoRefugioController::class, 'destroy']);
            Route::post('invitaciones', [EquipoRefugioController::class, 'invitar'])->middleware('throttle:20,1');
            Route::post('unirse', [EquipoRefugioController::class, 'unirse'])->middleware('throttle:15,1');
            Route::post('animales', [RefugioController::class, 'store']);
            Route::prefix('animales/{id}')->group(function () use ($rutasTratamientos) {
                Route::get('/', [RefugioController::class, 'show']);
                Route::patch('/', [RefugioController::class, 'update']);
                Route::patch('estado', [RefugioController::class, 'estado']);
                Route::post('movimientos', [RefugioController::class, 'estancia']);
                Route::get('salidas/{registro}', [RefugioController::class, 'salida']);
                Route::get('contactos-emergencia', [RefugioController::class, 'contactos']);
                Route::get('historial', [HistorialController::class, 'index']);
                Route::post('historial/{tipo}', [HistorialController::class, 'store'])->where('tipo', 'consultas');
                Route::post('agenda/{clase}', [AgendaController::class, 'store'])->where('clase', 'citas');
                Route::post('agenda/{clase}/{registro}/resolver', [AgendaController::class, 'resolver'])->where('clase', 'citas');
                Route::prefix('tratamientos')->controller(TratamientoController::class)->group($rutasTratamientos);
            });
        });
    });
});
