<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PetCareTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    public function test_registro_normaliza_correo_e_inicia_una_sesion(): void
    {
        $this->getJson('/api/estado')->assertOk()->assertJsonPath('base_de_datos_habilitada', true);
        $this->getJson('/api/yo')->assertUnauthorized();

        $this->postJson('/api/registro', [
            'nombre' => 'Ane',
            'correo' => 'Ane@example.com',
            'contrasena' => 'PetCare2026',
            'contrasena_confirmation' => 'PetCare2026',
        ])->assertCreated()
            ->assertJsonPath('usuario.correo', 'ane@example.com')
            ->assertJsonMissingPath('usuario.password');
        $this->assertAuthenticated();
        $this->assertDatabaseMissing('users', ['password' => 'PetCare2026']);
        $this->getJson('/api/yo')->assertOk()->assertJsonPath('nombre', 'Ane');
    }

    public function test_cierre_exige_autenticarse_de_nuevo(): void
    {
        $usuario = User::factory()->create(['email' => 'ane@example.com', 'password' => 'PetCare2026']);
        $this->postJson('/api/inicio-sesion', [
            'correo' => 'ane@example.com',
            'contrasena' => 'no-valida',
        ])->assertUnprocessable();
        $this->postJson('/api/inicio-sesion', [
            'correo' => 'ANE@example.com',
            'contrasena' => 'PetCare2026',
        ])->assertOk()->assertJsonPath('id', $usuario->id);
        $this->postJson('/api/cierre-sesion')->assertNoContent();
        $this->assertGuest('web');
    }

    public function test_mascota_persiste_con_su_peso_y_papelera(): void
    {
        $usuario = User::factory()->create(['password' => 'PetCare2026']);
        $this->actingAs($usuario);
        $datos = $this->ficha(['peso_actual_kg' => 4.25, 'propietario_id' => 99999]);
        $id = $this->postJson('/api/mascotas', $datos)->assertCreated()
            ->assertJsonPath('propietario_id', $usuario->id)
            ->assertJsonPath('especie.codigo', 'gato')
            ->assertJsonPath('peso_actual_kg', '4.250')->json('id');

        $this->patchJson("/api/mascotas/$id", ['nombre' => 'Nori', 'peso_actual_kg' => 5])
            ->assertOk()->assertJsonPath('peso_actual_kg', '5.000');
        $this->getJson('/api/mascotas')->assertOk()->assertJsonPath('0.nombre', 'Nori');
        $this->assertDatabaseCount('registros_sanitarios', 2);

        $this->deleteJson("/api/mascotas/$id", ['contrasena_actual' => 'incorrecta'])->assertUnprocessable();
        $this->deleteJson("/api/mascotas/$id", ['contrasena_actual' => 'PetCare2026'])->assertNoContent();
        $this->getJson("/api/mascotas/$id")->assertNotFound();
        $this->getJson('/api/papelera')->assertOk()->assertJsonPath('0.id', $id)->assertJsonPath('0.restaurable', true);
        $this->postJson("/api/mascotas/$id/restaurar")->assertOk();
        $this->getJson("/api/mascotas/$id")->assertOk()->assertJsonPath('eliminado_en', null);
    }

    public function test_no_se_puede_acceder_a_mascotas_ni_catalogos_privados_de_otra_cuenta(): void
    {
        $this->actingAs(User::factory()->create());
        $id = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $especie = $this->postJson('/api/especies', ['nombre' => 'Gecko'])->assertCreated()->json('id');

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/mascotas')->assertExactJson([]);
        $this->getJson("/api/mascotas/$id")->assertNotFound();
        $this->patchJson("/api/mascotas/$id", ['nombre' => 'Cambio'])->assertNotFound();
        $this->deleteJson("/api/mascotas/$id")->assertNotFound();
        $this->postJson("/api/mascotas/$id/restaurar")->assertNotFound();
        $this->postJson('/api/mascotas', $this->ficha(['especie_id' => $especie]))
            ->assertUnprocessable()->assertJsonValidationErrors('especie_id');
    }

    public function test_valida_las_fechas_y_que_la_raza_corresponda_a_la_especie(): void
    {
        $this->actingAs(User::factory()->create());
        $this->postJson('/api/mascotas', $this->ficha([
            'anio_nacimiento' => 2021, 'mes_nacimiento' => 2, 'dia_nacimiento' => 29,
        ]))->assertUnprocessable()->assertJsonValidationErrors('dia_nacimiento');
        $raza = DB::table('razas')->where('nombre', 'Labrador')->value('id');
        $this->postJson('/api/mascotas', $this->ficha(['raza_id' => $raza]))
            ->assertUnprocessable()->assertJsonValidationErrors('raza_id');
    }

    public function test_historial_peso_auditoria_y_previsiones_del_calendario(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 21)->setTime(12, 0));
        $this->actingAs(User::factory()->create());
        $id = $this->postJson('/api/mascotas', $this->ficha(['peso_actual_kg' => 4]))->assertCreated()->json('id');
        $peso = $this->postJson("/api/mascotas/$id/historial/pesos", [
            'peso_kg' => 5, 'fecha_peso' => '2026-12-21',
        ])->assertCreated()->json('id');
        $this->getJson("/api/mascotas/$id")->assertJsonPath('peso_actual_kg', '5.000');
        $this->deleteJson("/api/mascotas/$id/historial/pesos/$peso", ['motivo_correccion' => 'Error de registro'])->assertNoContent();
        $this->getJson("/api/mascotas/$id")->assertJsonPath('peso_actual_kg', '4.000');
        $this->getJson("/api/mascotas/$id/auditoria")->assertJsonPath('data.0.motivo', 'Error de registro');

        $vacuna = $this->postJson("/api/mascotas/$id/historial/vacunas", [
            'nombre' => 'Ejemplo', 'fecha_administracion' => '2026-11-21', 'proxima_dosis_fecha' => '2026-12-21',
        ])->assertCreated()->json('id');
        $calendario = '/api/calendario?desde=2026-12-21&hasta=2026-12-21&zona_horaria=Europe/Madrid';
        $this->getJson($calendario)->assertOk()->assertJsonPath('eventos.0.tipo', 'vacuna');
        $this->postJson("/api/mascotas/$id/historial/vacunas/$vacuna/siguiente", [
            'nombre' => 'Ejemplo', 'fecha_administracion' => '2026-12-21',
        ])->assertCreated();
        $this->getJson($calendario)->assertJsonCount(0, 'eventos');
        $this->postJson("/api/mascotas/$id/historial/consultas", [
            'motivo' => 'Revisión', 'fecha_consulta' => '2026-12-21',
        ])->assertCreated();
        $this->getJson('/api/estadisticas?desde=2026-12-01&hasta=2026-12-21')
            ->assertOk()->assertJsonPath('registros.0.tipo', 'consulta')->assertJsonPath('limitado', false);
    }

    public function test_agenda_respeta_zona_horaria_y_tiene_transiciones_con_permiso(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 21)->setTime(12, 0));
        $this->actingAs(User::factory()->create());
        $id = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $ruta = "/api/mascotas/$id/agenda/tareas";
        $tarea = $this->postJson($ruta, [
            'titulo' => 'Revisión', 'fecha_hora_programada' => '2026-12-21T23:30:00Z',
        ])->assertCreated()->assertJsonPath('estado', 'pendiente')->json('id');
        $url = '/api/calendario?desde=2026-12-22&hasta=2026-12-22&zona_horaria=Europe/Madrid';
        $this->getJson($url)->assertOk()->assertJsonPath('eventos.0.fecha', '2026-12-22');
        $this->postJson("$ruta/$tarea/resolver", ['estado' => 'completada'])
            ->assertOk()->assertJsonPath('estado', 'completada')->assertJsonPath('puede_resolver', false);
        $this->postJson("$ruta/$tarea/resolver", ['estado' => 'cancelada'])->assertUnprocessable();
        $this->actingAs(User::factory()->create());
        $this->getJson($url)->assertJsonCount(0, 'eventos');
        $this->deleteJson("$ruta/$tarea")->assertNotFound();
    }

    public function test_fotos_y_archivos_son_privados(): void
    {
        Storage::fake('local');
        $usuario = User::factory()->create();
        $this->actingAs($usuario);
        $id = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';
        $foto = $this->post("/api/mascotas/$id/fotografia", [
            'fotografia' => UploadedFile::fake()->createWithContent('foto.png', base64_decode($png)),
        ], ['Accept' => 'application/json'])->assertOk()->json('foto_url');
        $archivo = $this->postJson("/api/mascotas/$id/historial/archivos", [
            'archivo_url' => 'data:image/png;base64,'.$png,
            'archivo_nombre' => 'ficha.png',
            'fecha_archivo' => today()->toDateString(),
            'titulo_archivo' => 'Ficha anterior',
        ])->assertCreated()->assertJsonMissingPath('archivo_ruta')->json('archivo_url');
        $this->get($foto)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get($archivo)->assertDownload('ficha.png');
        $this->actingAs(User::factory()->create());
        $this->get($foto)->assertNotFound();
        $this->get($archivo)->assertNotFound();
    }

    public function test_configuracion_de_cuenta_y_contactos(): void
    {
        $usuario = User::factory()->create(['password' => 'PetCare2026']);
        $this->actingAs($usuario);
        $id = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $this->patchJson('/api/yo', [
            'nombre' => 'Ane', 'correo' => 'ANE@example.com', 'telefono_emergencia' => '+34 600 000 000',
            'contrasena_actual' => 'PetCare2026',
        ])->assertOk()->assertJsonPath('correo', 'ane@example.com');
        $this->getJson("/api/mascotas/$id/contactos-emergencia")->assertJsonPath('0.nombre', 'Ane');
        $this->deleteJson('/api/yo', ['contrasena_actual' => 'PetCare2026'])->assertUnprocessable();
        $this->deleteJson("/api/mascotas/$id", ['contrasena_actual' => 'PetCare2026'])->assertNoContent();
        $this->deleteJson('/api/yo', ['contrasena_actual' => 'PetCare2026'])->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $usuario->id]);
        $this->assertDatabaseMissing('animales', ['id' => $id]);
    }

    public function test_invitaciones_son_de_un_uso_y_los_permisos_se_aplican_en_la_api(): void
    {
        $propietario = User::factory()->create(['password' => 'PetCare2026']);
        $ayudante = User::factory()->create();
        $this->actingAs($propietario);
        $id = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $tarea = $this->postJson("/api/mascotas/$id/agenda/tareas", [
            'titulo' => 'Revisión', 'fecha_hora_programada' => '2026-12-21T09:00:00Z',
        ])->assertCreated()->json('id');
        $codigo = $this->postJson("/api/mascotas/$id/codigos", [
            'contrasena_actual' => 'PetCare2026', 'permisos' => ['agenda'],
        ])->assertCreated()->json('codigo');
        $this->getJson("/api/mascotas/$id/codigos")->assertJsonMissingPath('0.codigo_hash');
        $this->actingAs($ayudante);
        $this->postJson('/api/compartir/consultar', ['codigo' => $codigo])->assertOk()->assertJsonPath('permisos.0', 'agenda');
        $this->postJson('/api/compartir/aceptar', ['codigo' => $codigo])->assertOk()->assertJsonPath('mascota_id', $id);
        $this->getJson('/api/mascotas')->assertOk()->assertJsonPath('0.permiso', 'ayudante');
        $this->postJson('/api/compartir/aceptar', ['codigo' => $codigo])->assertUnprocessable();
        $this->patchJson("/api/mascotas/$id", ['nombre' => 'No permitido'])->assertNotFound();
        $this->postJson("/api/mascotas/$id/historial/consultas", [
            'fecha_consulta' => today()->toDateString(), 'motivo' => 'Consulta de prueba',
        ])->assertForbidden();
        $rutaResolver = "/api/mascotas/$id/agenda/tareas/$tarea/resolver";
        $this->postJson($rutaResolver, ['estado' => 'completada'])->assertOk()->assertJsonPath('estado', 'pendiente_confirmacion');
        $this->postJson($rutaResolver, ['estado' => 'completada'])->assertForbidden();
        $this->actingAs($propietario);
        $this->postJson($rutaResolver, ['estado' => 'completada'])->assertOk()->assertJsonPath('estado', 'completada');
        $rutaVinculo = "/api/mascotas/$id/colaboradores/$ayudante->id";
        $this->deleteJson($rutaVinculo)->assertNoContent();
        $this->getJson('/api/papelera/colaboraciones')->assertOk()->assertJsonPath('0.usuario_id', $ayudante->id);
        $this->actingAs($ayudante);
        $this->getJson("/api/mascotas/$id")->assertNotFound();
        $this->postJson("$rutaVinculo/restaurar")->assertNotFound();
        $this->actingAs($propietario);
        $this->postJson("$rutaVinculo/restaurar")->assertNoContent();
        $this->actingAs($ayudante);
        $this->getJson("/api/mascotas/$id")->assertOk();
    }

    private function ficha(array $datos = []): array
    {
        return [
            'nombre' => 'Ámbar',
            'esterilizacion' => 'desconocido',
            'especie_id' => DB::table('especies')->where('codigo', 'gato')->value('id'),
            ...$datos,
        ];
    }

    public function test_pautas_dosis_y_stock_se_resuelven_sin_doble_descuento(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 21)->setTime(16, 0));
        $this->actingAs(User::factory()->create());
        $animal = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $medicamento = $this->postJson('/api/medicamentos', ['nombre' => 'Medicación de prueba', 'formato' => 'ml'])->assertCreated()->json('id');
        $ruta = "/api/mascotas/$animal/tratamientos";
        $pauta = [
            'nombre' => 'Tratamiento de prueba', 'tipo' => 'medicamento', 'medicamento_id' => $medicamento,
            'indicaciones' => 'Datos ficticios', 'cantidad' => 1.25, 'tipo_frecuencia' => 'diaria',
            'fecha_inicio' => '2026-12-20', 'horarios' => ['09:00', '19:00'], 'zona_horaria' => 'Europe/Madrid',
        ];
        $id = $this->postJson($ruta, $pauta)->assertCreated()->assertJsonPath('version_actual.unidad', 'ml')->json('id');
        $ruta .= "/$id";
        $this->postJson("$ruta/stock", ['unidades' => 0, 'aviso' => true, 'dias_antelacion_aviso' => 5])
            ->assertOk()->assertJsonPath('resumen_stock.alerta', true);
        $dosis = $this->getJson("$ruta/dosis?desde=2026-12-21&hasta=2026-12-21")->assertJsonCount(2)->json('0');
        $this->assertSame('2026-12-21T08:00:00.000Z', $dosis['fecha_hora_programada']);
        $datos = [
            'estado' => 'administrada', 'fecha_hora_real' => '2026-12-21T09:00:00Z',
            'fecha_hora_programada' => $dosis['fecha_hora_programada'], 'version_tratamiento_id' => $dosis['version_tratamiento_id'],
        ];
        $this->postJson("$ruta/dosis", $datos)->assertUnprocessable();
        $this->assertDatabaseCount('resoluciones_dosis', 0);
        $this->postJson("$ruta/stock", ['unidades' => 2, 'aviso' => false])->assertOk();
        $rid = $this->postJson("$ruta/dosis", $datos)->assertCreated()->json('id');
        $this->postJson("$ruta/dosis", $datos)->assertUnprocessable();
        $this->getJson("/api/mascotas/$animal/tratamientos")->assertJsonPath('0.resumen_stock.unidades_disponibles', 0.75);
        $this->patchJson("$ruta/dosis/$rid", [...$datos, 'estado' => 'omitida', 'motivo_correccion' => 'Corrección de registro'])->assertOk();
        $this->patchJson($ruta, [...$pauta, 'horarios' => ['20:00'], 'motivo_cambio' => 'Nueva pauta indicada'])
            ->assertOk()->assertJsonPath('version_actual.numero_version', 2);
        $this->getJson("$ruta/dosis?desde=2026-12-21&hasta=2026-12-21")->assertJsonCount(2)->assertJsonPath('0.estado', 'omitida');
        $this->assertDatabaseHas('tratamientos', ['id' => $id, 'saldo_miles' => 2000]);
        $this->getJson('/api/calendario?desde=2026-12-21&hasta=2026-12-21&tipo=dosis')->assertOk()->assertJsonCount(2, 'eventos');
    }

    public function test_refugio_aisla_centros_y_cuidadores_conservando_documentos_de_salida(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 21)->setTime(16, 0));
        $this->postJson('/api/registro', [
            'nombre' => 'Ane', 'correo' => 'gestora@example.com', 'espacio' => 'refugio',
            'modo_refugio' => 'crear', 'nombre_refugio' => 'Refugio de prueba',
            'contrasena' => 'PetCare2026', 'contrasena_confirmation' => 'PetCare2026',
        ])->assertCreated()->assertJsonPath('usuario.espacio', 'refugio');
        $gestora = User::where('email', 'gestora@example.com')->firstOrFail();
        $this->postJson('/api/mascotas', $this->ficha())->assertForbidden();
        $ruta = '/api/refugio/animales';
        $base = [
            'especie_id' => DB::table('especies')->where('codigo', 'gato')->value('id'),
            'fecha' => '2026-12-20', 'procedencia_destino' => 'Centro de ejemplo', 'motivo' => 'Ingreso',
        ];
        $a = $this->postJson($ruta, [...$base, 'nombre' => 'Brisa'])->assertCreated()->assertJsonPath('movimientos.0.tipo', 'entrada')->json('mascota.id');
        $b = $this->postJson($ruta, [...$base, 'nombre' => 'Nala'])->assertCreated()->json('mascota.id');
        $this->assertDatabaseHas('animales', ['id' => $a, 'propietario_id' => null]);
        $this->getJson("/api/mascotas/$a")->assertNotFound();
        $this->postJson('/api/refugio/invitaciones', [
            'correo' => 'cuidadora@example.com', 'todos' => false, 'animal_ids' => [],
        ])->assertUnprocessable();
        $codigo = $this->postJson('/api/refugio/invitaciones', [
            'correo' => 'cuidadora@example.com', 'todos' => false, 'animal_ids' => [$a], 'permisos' => ['consultas'],
        ])->assertCreated()->json('codigo');
        $this->postJson('/api/cierre-sesion')->assertNoContent();
        $alta = [
            'nombre' => 'Zaindaria', 'espacio' => 'refugio', 'modo_refugio' => 'unirse', 'codigo_refugio' => $codigo,
            'contrasena' => 'PetCare2026', 'contrasena_confirmation' => 'PetCare2026',
        ];
        $this->postJson('/api/registro', [...$alta, 'correo' => 'otra@example.com'])->assertUnprocessable();
        $this->assertDatabaseMissing('users', ['email' => 'otra@example.com']);
        $this->postJson('/api/registro', [...$alta, 'correo' => 'cuidadora@example.com'])->assertCreated();
        $cuidadora = User::where('email', 'cuidadora@example.com')->firstOrFail();
        $this->assertDatabaseHas('cuidadores_refugio', ['usuario_id' => $cuidadora->id, 'todos' => false]);
        $this->actingAs($cuidadora, 'sanctum');
        $this->getJson('/api/refugio')->assertOk()->assertJsonPath('gestor', false)->assertJsonCount(1, 'animales');
        $this->getJson("$ruta/$b/historial")->assertNotFound();
        $this->getJson('/api/refugio/cuidadores')->assertForbidden();
        $this->patchJson("$ruta/$a", ['nombre' => 'No autorizado'])->assertForbidden();
        $this->postJson("$ruta/$a/historial/consultas", [
            'motivo' => 'Consulta de ingreso', 'fecha_consulta' => '2026-12-21',
        ])->assertCreated();
        $cita = $this->postJson("$ruta/$a/agenda/citas", [
            'titulo' => 'Revisión', 'fecha_hora_inicio' => '2026-12-21T17:00:00Z',
        ])->assertCreated()->json('id');
        $this->getJson('/api/refugio/agenda?desde=2026-12-21&hasta=2026-12-21')
            ->assertOk()->assertJsonPath('eventos.0.puede_resolver', true);
        $this->postJson("$ruta/$a/agenda/citas/$cita/resolver", ['estado' => 'realizada'])->assertOk();
        $this->actingAs($gestora);
        $id = $this->postJson("$ruta/$a/tratamientos", [
            'nombre' => 'Cuidado de prueba', 'tipo' => 'cuidado', 'indicaciones' => 'Pauta ficticia',
            'tipo_frecuencia' => 'diaria', 'fecha_inicio' => '2026-12-20', 'horarios' => ['10:00'],
        ])->assertCreated()->json('id');
        $this->postJson("$ruta/$a/movimientos", [
            'tipo' => 'salida', 'fecha' => '2026-12-21', 'procedencia_destino' => 'Familia de ejemplo',
            'motivo' => 'Adopción', 'adopcion' => true, 'cerrar_cuidados' => true,
        ])->assertCreated()->assertJsonPath('movimientos.1.adopcion', true);
        $salida = DB::table('movimientos_refugio')->where(['animal_id' => $a, 'tipo' => 'salida'])->value('id');
        $this->assertDatabaseHas('tratamientos', ['id' => $id, 'estado' => 'finalizado']);
        $this->postJson("$ruta/$a/historial/consultas", [
            'motivo' => 'Fuera del refugio', 'fecha_consulta' => '2026-12-21',
        ])->assertUnprocessable();
        $this->getJson("$ruta/$a/salidas/$salida")->assertOk()
            ->assertJsonPath('tratamientos.0.estado', 'en_curso')->assertJsonPath('historial.0.titulo', 'Consulta de ingreso');
        $this->patchJson("$ruta/$a", ['nombre' => 'Brisa actualizada'])->assertOk();
        $this->postJson("$ruta/$a/movimientos", [
            ...$base, 'tipo' => 'entrada', 'fecha' => '2026-12-21',
        ])->assertCreated()->assertJsonPath('movimientos.2.tipo', 'entrada');
        $this->getJson("$ruta/$a/salidas/$salida")->assertJsonPath('mascota.nombre', 'Brisa');
        $this->deleteJson('/api/refugio/cuidadores/'.$cuidadora->id)->assertNoContent();
        $this->actingAs($cuidadora);
        $this->getJson("$ruta/$a/salidas/$salida")->assertNotFound();
        $this->postJson('/api/refugio/unirse', ['codigo_refugio' => $codigo])->assertUnprocessable();
    }

    public function test_exportacion_y_limpieza_respetan_propietario_y_plazo(): void
    {
        $usuario = User::factory()->create(['password' => 'PetCare2026']);
        $this->actingAs($usuario);
        $activa = $this->postJson('/api/mascotas', $this->ficha(['nombre' => 'Activa']))->assertCreated()->json('id');
        $antigua = $this->postJson('/api/mascotas', $this->ficha(['nombre' => 'Antigua']))->assertCreated()->json('id');
        $this->deleteJson("/api/mascotas/$antigua", ['contrasena_actual' => 'PetCare2026'])->assertNoContent();
        Storage::fake('local');
        Storage::disk('local')->put('fotografias/prueba.png', 'prueba');
        DB::table('animales')->where('id', $antigua)->update([
            'deleted_at' => now()->subDays(31),
            'fotografia_ruta' => 'fotografias/prueba.png',
        ]);
        $this->getJson('/api/yo/exportacion')->assertOk()->assertJsonCount(1, 'animales')
            ->assertJsonPath('animales.0.ficha.id', $activa)->assertJsonMissingPath('cuenta.password');
        $this->get("/api/mascotas/$antigua/fotografia")->assertNotFound();
        $this->artisan('petcare:limpiar-papelera')->assertExitCode(0);
        Storage::disk('local')->assertMissing('fotografias/prueba.png');
        $this->assertDatabaseMissing('animales', ['id' => $antigua]);
        $this->assertDatabaseHas('animales', ['id' => $activa]);
    }

    public function test_horario_diario_e_intervalo_real_al_cambiar_la_hora(): void
    {
        $this->actingAs(User::factory()->create());
        $animal = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $ruta = "/api/mascotas/$animal/tratamientos";
        $base = [
            'nombre' => 'Cuidado de prueba', 'tipo' => 'cuidado', 'indicaciones' => 'Ejemplo',
            'fecha_inicio' => '2026-03-28', 'zona_horaria' => 'Europe/Madrid',
        ];
        $diaria = $this->postJson($ruta, [
            ...$base, 'tipo_frecuencia' => 'diaria', 'horarios' => ['09:00'],
        ])->assertCreated()->json('id');
        $cadaHoras = $this->postJson($ruta, [
            ...$base, 'tipo_frecuencia' => 'cada_horas', 'intervalo_horas' => 24, 'hora_inicio' => '09:00',
        ])->assertCreated()->json('id');
        $semanal = $this->postJson($ruta, [
            ...$base, 'tipo_frecuencia' => 'dias_semana', 'dias_semana' => [7], 'horarios' => ['09:00'],
        ])->assertCreated()->json('id');
        $rango = '?desde=2026-03-28&hasta=2026-03-29';
        $this->getJson("$ruta/$diaria/dosis$rango")->assertOk()
            ->assertJsonPath('0.fecha_hora_programada', '2026-03-28T08:00:00.000Z')
            ->assertJsonPath('1.fecha_hora_programada', '2026-03-29T07:00:00.000Z');
        $this->getJson("$ruta/$cadaHoras/dosis$rango")->assertOk()->assertJsonPath('1.fecha_hora_programada', '2026-03-29T08:00:00.000Z');
        $this->getJson("$ruta/$semanal/dosis$rango")->assertOk()->assertJsonCount(1)
            ->assertJsonPath('0.fecha_hora_programada', '2026-03-29T07:00:00.000Z');
    }

    public function test_marcar_dosis_como_leida_no_descuenta_stock_y_sigue_en_emergencias(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 21)->setTime(16, 0));
        $this->actingAs(User::factory()->create());
        $animal = $this->postJson('/api/mascotas', $this->ficha())->assertCreated()->json('id');
        $medicamento = $this->postJson('/api/medicamentos', ['nombre' => 'Medicación leída', 'formato' => 'ml'])->assertCreated()->json('id');
        $ruta = "/api/mascotas/$animal/tratamientos";
        $id = $this->postJson($ruta, [
            'nombre' => 'Antibiótico', 'tipo' => 'medicamento', 'medicamento_id' => $medicamento,
            'indicaciones' => 'Cada 24h', 'cantidad' => 2, 'tipo_frecuencia' => 'diaria',
            'fecha_inicio' => '2026-12-20', 'horarios' => ['09:00'], 'zona_horaria' => 'Europe/Madrid',
        ])->assertCreated()->json('id');
        $this->postJson("$ruta/$id/stock", ['unidades' => 5, 'aviso' => false])->assertOk();
        $this->getJson($ruta)->assertOk()->assertJsonPath('0.dosis_atrasadas_cantidad', 2);
        $dosis = $this->getJson("$ruta/$id/dosis?desde=2026-12-20&hasta=2026-12-21")->assertOk()->json('0');
        $this->postJson("$ruta/$id/dosis", [
            'estado' => 'leida',
            'motivo_omision' => 'No administrada (leída)',
            'version_tratamiento_id' => $dosis['version_tratamiento_id'],
            'fecha_hora_programada' => $dosis['fecha_hora_programada'],
        ])->assertCreated()->assertJsonPath('estado', 'leida');
        $this->assertDatabaseHas('tratamientos', ['id' => $id, 'saldo_miles' => 5000]);
        $this->getJson($ruta)->assertOk()
            ->assertJsonPath('0.dosis_atrasadas_cantidad', 1)
            ->assertJsonPath('0.dosis_atrasadas_leidas_cantidad', 1)
            ->assertJsonPath('0.ultima_toma_en', null);
        $this->getJson("$ruta/$id/dosis?desde=2026-12-20&hasta=2026-12-21")->assertOk()
            ->assertJsonPath('0.estado', 'leida');
    }
}
