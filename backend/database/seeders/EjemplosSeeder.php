<?php

namespace Database\Seeders;

use App\Http\Controllers\Api\AgendaController;
use App\Http\Controllers\Api\HistorialController;
use App\Http\Controllers\Api\RefugioController;
use App\Http\Controllers\Api\TratamientoController;
use App\Models\Animal;
use App\Models\User;
use App\Support\AccesoRefugio;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class EjemplosSeeder extends Seeder
{
    private const ZONA = 'Europe/Madrid';

    private const CLAVE = 'PetCareEjemplos26!';

    private CarbonImmutable $hoy;

    public function run(): void
    {
        if (! app()->environment('testing') && (! app()->environment('ejemplos')
            || DB::getDriverName() !== 'pgsql' || DB::connection()->getDatabaseName() !== 'petcare_ejemplos')) {
            throw new RuntimeException('Los ejemplos solo se cargan en la base aislada petcare_ejemplos.');
        }

        $this->hoy = CarbonImmutable::today(self::ZONA);
        DB::transaction(function (): void {
            // No reponer datos eliminados ni sobrescribir cambios al reiniciar.
            if (DB::table('users')->exists()) {
                return;
            }

            $this->call(DatabaseSeeder::class);
            $anterior = app('request');
            try {
                $this->personal();
                $this->refugio();
            } finally {
                app()->instance('request', $anterior);
            }
        });
    }

    private function personal(): void
    {
        $titular = $this->usuario('Ane Martín', 'personal');
        $ayudante = $this->usuario('Iker Ruiz', 'ayudante');
        $ambar = $this->animal('Ámbar', 'perro', '#ca864c', '#f7e3bd', [
            'propietario_id' => $titular->id, 'sexo' => 'hembra', 'anio_nacimiento' => $this->hoy->year - 5,
            'observaciones' => 'Le encanta pasear y buscar su pelota.', 'clinica_habitual' => 'Clínica Huellas (ficticia)',
        ]);
        $luna = $this->animal('Luna', 'gato', '#596779', '#e3e7fb', [
            'propietario_id' => $titular->id, 'sexo' => 'hembra', 'anio_nacimiento' => $this->hoy->year - 3,
            'observaciones' => 'Suele dormir en la ventana. Prefiere las visitas tranquilas.',
        ]);
        $milo = $this->animal('Milo', 'conejo', '#aa7563', '#f6dfdf', [
            'propietario_id' => $titular->id, 'sexo' => 'macho', 'anio_nacimiento' => $this->hoy->year - 2,
            'observaciones' => 'Tiene una manta favorita y un túnel de cartón.',
        ]);
        $ambar->colaboraciones()->create(['usuario_id' => $ayudante->id, 'permisos' => ['agenda']]);

        $this->consulta($titular, $ambar, 'Revisión anual', -8);
        $this->historial($titular, $ambar, 'pesos', ['fecha_peso' => $this->fecha(-15), 'peso_kg' => 17.8]);
        $this->historial($titular, $ambar, 'pesos', ['fecha_peso' => $this->fecha(-3), 'peso_kg' => 18.2]);
        $this->historial($titular, $luna, 'vacunas', [
            'nombre' => 'Vacuna de ejemplo', 'fecha_administracion' => $this->fecha(-28),
            'proxima_dosis_fecha' => $this->fecha(2),
        ]);
        $this->consulta($titular, $milo, 'Control de rutina', -4);
        $this->cita($titular, $luna, 'Revisión veterinaria de Luna', 2);
        $pendiente = $this->cita($titular, $ambar, 'Paseo y revisión del arnés', 0, 'tareas');
        $ruta = $this->ruta($ambar)."/agenda/tareas/$pendiente/resolver";
        app(AgendaController::class)->resolver($this->solicitud($ayudante, $ruta, ['estado' => 'completada']), (string) $ambar->id, 'tareas', (string) $pendiente);
        $this->cita($titular, $milo, 'Renovar la cama de Milo', 1, 'tareas');
        $this->tratamiento($titular, $ambar, 'Pauta de ejemplo de Ámbar', -3, conStock: true);
    }

    private function refugio(): void
    {
        $gestora = $this->usuario('Nerea Soto', 'refugio', 'refugio');
        $cuidador = $this->usuario('Unai Gil', 'cuidador', 'refugio');
        $centro = DB::table('refugios')->insertGetId([
            'gestor_id' => $gestora->id, 'nombre' => 'Refugio Bosque Verde',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $animales = [];
        foreach ([
            ['Brisa', 'perro', '#96694e', '#e6eed5', 'ingreso', -1, 'Aviso vecinal'],
            ['Nala', 'gato', '#a17047', '#f8ead1', 'seguimiento', -5, 'Traslado desde otro centro'],
            ['Coco', 'perro', '#675454', '#dcece9', 'estable', -18, 'Acogida temporal'],
            ['Pipo', 'conejo', '#746375', '#eee1f6', 'estable', -9, 'Entrega voluntaria'],
        ] as [$nombre, $especie, $color, $fondo, $estado, $dia, $procedencia]) {
            $animal = $this->animal($nombre, $especie, $color, $fondo, [
                'refugio_id' => $centro, 'estado_refugio' => $estado, 'clinica_habitual' => 'Clínica Bosque (ficticia)',
            ]);
            $this->movimiento($gestora, $animal, 'entrada', $dia, $procedencia, 'Ingreso en el centro', ['estado' => $estado]);
            $animales[] = $animal;
        }
        [$brisa, $nala, $coco, $pipo] = $animales;
        $idCuidador = DB::table('cuidadores_refugio')->insertGetId([
            'refugio_id' => $centro, 'usuario_id' => $cuidador->id, 'todos' => false,
            'permisos' => json_encode(['consultas', 'dosis'], JSON_THROW_ON_ERROR),
        ]);
        AccesoRefugio::asignar($idCuidador, $centro, [$brisa->id, $nala->id]);
        $this->consulta($gestora, $brisa, 'Valoración tras el ingreso', -1);
        $this->consulta($gestora, $nala, 'Control de seguimiento', -2);
        $this->consulta($gestora, $coco, 'Revisión antes de la adopción', -7);
        $this->cita($cuidador, $brisa, 'Primera revisión de Brisa', 1);
        $this->cita($gestora, $pipo, 'Visita de posible acogida', 3);
        $this->tratamiento($gestora, $nala, 'Seguimiento diario de Nala', -3);
        $this->tratamiento($gestora, $coco, 'Seguimiento de adaptación', -15, resolver: false);
        $this->movimiento($gestora, $coco, 'salida', -6, 'Familia de acogida ficticia', 'Adopción definitiva', [
            'adopcion' => true, 'cerrar_cuidados' => true,
        ]);
    }

    private function usuario(string $nombre, string $correo, string $espacio = 'personal'): User
    {
        return User::create(['name' => $nombre, 'email' => "$correo@petcare.test", 'password' => self::CLAVE, 'espacio' => $espacio]);
    }

    private function animal(string $nombre, string $especie, string $color, string $fondo, array $datos): Animal
    {
        $animal = new Animal;
        $animal->forceFill([
            ...$datos, 'nombre' => $nombre, 'esterilizacion' => 'desconocido',
            'especie_id' => DB::table('especies')->where('codigo', $especie)->value('id'),
        ])->save();
        $ruta = "fotografias/ejemplos/{$animal->id}.svg";
        $plantilla = file_get_contents(__DIR__."/ilustraciones/$especie.svg");
        if ($plantilla === false || ! Storage::disk('local')->put($ruta, strtr($plantilla, ['#C0A001' => $color, '#C0A002' => $fondo]))) {
            throw new RuntimeException('No se pudo guardar la ilustración de '.$nombre);
        }
        $animal->forceFill(['fotografia_ruta' => $ruta])->save();

        return $animal;
    }

    private function solicitud(User $actor, string $ruta, array $datos): Request
    {
        $request = Request::create($ruta, 'POST', $datos);
        // Los recursos JSON también resuelven la petición desde el contenedor.
        app()->instance('request', $request);

        return $request->setUserResolver(fn () => $actor);
    }

    private function ruta(Animal $animal): string
    {
        return ($animal->refugio_id === null ? '/api/mascotas/' : '/api/refugio/animales/').$animal->id;
    }

    private function fecha(int $dia): string
    {
        return $this->hoy->addDays($dia)->toDateString();
    }

    private function consulta(User $actor, Animal $animal, string $motivo, int $dia): void
    {
        $this->historial($actor, $animal, 'consultas', [
            'fecha_consulta' => $this->fecha($dia), 'motivo' => $motivo, 'clinica_veterinario' => 'Equipo veterinario ficticio',
        ]);
    }

    private function historial(User $actor, Animal $animal, string $tipo, array $datos): void
    {
        app(HistorialController::class)->store($this->solicitud($actor, $this->ruta($animal)."/historial/$tipo", $datos), (string) $animal->id, $tipo);
    }

    private function cita(User $actor, Animal $animal, string $titulo, int $dia, string $clase = 'citas'): int
    {
        $campo = $clase === 'citas' ? 'fecha_hora_inicio' : 'fecha_hora_programada';
        $datos = ['titulo' => $titulo, $campo => $this->hoy->addDays($dia)->setTime(17, 0)->toIso8601String()];

        return app(AgendaController::class)->store($this->solicitud($actor, $this->ruta($animal)."/agenda/$clase", $datos), (string) $animal->id, $clase)->getData()->id;
    }

    private function movimiento(User $actor, Animal $animal, string $tipo, int $dia, string $destino, string $motivo, array $opciones): void
    {
        $datos = ['tipo' => $tipo, 'fecha' => $this->fecha($dia), 'procedencia_destino' => $destino, 'motivo' => $motivo, ...$opciones];
        app(RefugioController::class)->estancia($this->solicitud($actor, $this->ruta($animal).'/movimientos', $datos), (string) $animal->id);
    }

    private function tratamiento(User $actor, Animal $animal, string $nombre, int $inicio, bool $conStock = false, bool $resolver = true): void
    {
        $controlador = app(TratamientoController::class);
        $ruta = $this->ruta($animal).'/tratamientos';
        $datos = [
            'nombre' => $nombre, 'tipo' => $conStock ? 'medicamento' : 'cuidado',
            'indicaciones' => 'Caso ficticio para probar el registro de cuidados; no es una pauta clínica.',
            'tipo_frecuencia' => 'diaria', 'horarios' => ['09:00', '21:00'],
            'fecha_inicio' => $this->fecha($inicio), 'zona_horaria' => self::ZONA,
        ];
        if ($conStock) {
            $datos['cantidad'] = 1;
            $datos['medicamento_id'] = DB::table('medicamentos')->insertGetId([
                'usuario_id' => $actor->id, 'nombre' => 'Producto ficticio PetCare', 'formato' => 'ml',
            ]);
        }
        $tratamiento = $controlador->store($this->solicitud($actor, $ruta, $datos), (string) $animal->id)->getData();
        $id = (string) $tratamiento->id;
        if ($conStock) {
            $controlador->stock($this->solicitud($actor, "$ruta/$id/stock", [
                'unidades' => 3, 'aviso' => true, 'dias_antelacion_aviso' => 3,
            ]), (string) $animal->id, $id);
        }
        if ($resolver) {
            $instante = $this->hoy->subDay()->setTime(9, 0);
            $controlador->resolver($this->solicitud($actor, "$ruta/$id/dosis", [
                'estado' => 'administrada', 'fecha_hora_programada' => $instante->toIso8601String(),
                'fecha_hora_real' => $instante->addMinutes(10)->toIso8601String(),
                'version_tratamiento_id' => $tratamiento->version_actual->id,
                'observaciones' => 'Registro de ejemplo sin incidencias.',
            ]), (string) $animal->id, $id);
        }
    }
}
