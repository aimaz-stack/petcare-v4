<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\EjemplosSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class EjemplosTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    public function test_los_catalogos_normales_no_crean_cuentas_ni_mascotas(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->assertDatabaseHas('especies', ['codigo' => 'gato']);
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('animales', 0);
    }

    public function test_ejemplos_personales_con_stock_historial_agenda_y_colaboracion(): void
    {
        $this->travelTo(now()->setDate(2026, 12, 22)->setTime(16, 0));
        Storage::fake('local');
        $this->seed(EjemplosSeeder::class);
        $this->postJson('/api/inicio-sesion', [
            'correo' => 'personal@petcare.test', 'contrasena' => 'PetCareEjemplos26!',
        ])->assertOk()->assertJsonPath('espacio', 'personal');
        $mascotas = collect($this->getJson('/api/mascotas')->assertOk()->assertJsonCount(3)->json())->keyBy('nombre');
        $ambar = $mascotas['Ámbar']['id'];
        $this->get($mascotas['Ámbar']['foto_url'])->assertOk()->assertHeader('Content-Type', 'image/svg+xml');
        $this->getJson("/api/mascotas/$ambar/historial")->assertOk()->assertJsonCount(3);
        $tratamiento = $this->getJson("/api/mascotas/$ambar/tratamientos")->assertOk()
            ->assertJsonPath('0.resumen_stock.alerta', true)->assertJsonPath('0.resumen_stock.unidades_disponibles', 2)->json('0.id');
        $this->getJson("/api/mascotas/$ambar/tratamientos/$tratamiento/dosis?desde=2026-12-21&hasta=2026-12-22")
            ->assertOk()->assertJsonPath('0.estado', 'administrada')->assertJsonFragment(['estado' => 'pendiente']);
        $this->getJson('/api/calendario?desde=2026-12-22&hasta=2026-12-24')
            ->assertOk()->assertJsonFragment(['estado' => 'pendiente_confirmacion'])->assertJsonFragment(['tipo' => 'vacuna']);

        $this->actingAs(User::where('email', 'ayudante@petcare.test')->firstOrFail());
        $this->getJson('/api/mascotas')->assertOk()->assertJsonCount(1)->assertJsonPath('0.permiso', 'ayudante');
        $this->get($mascotas['Luna']['foto_url'])->assertNotFound();

        DB::table('animales')->where('id', $ambar)->update(['nombre' => 'Ámbar editada']);
        $this->seed(EjemplosSeeder::class);
        $this->assertDatabaseHas('animales', ['id' => $ambar, 'nombre' => 'Ámbar editada']);
        $this->assertDatabaseCount('animales', 7);
        $this->assertDatabaseCount('users', 4);
    }

    public function test_ejemplos_del_refugio_con_ingreso_seguimiento_adopcion_y_permisos(): void
    {
        Storage::fake('local');
        $this->seed(EjemplosSeeder::class);
        $this->postJson('/api/inicio-sesion', [
            'correo' => 'refugio@petcare.test', 'contrasena' => 'PetCareEjemplos26!',
        ])->assertOk()->assertJsonPath('espacio', 'refugio');
        $animales = collect($this->getJson('/api/refugio')->assertOk()->assertJsonPath('gestor', true)
            ->assertJsonCount(4, 'animales')->json('animales'))->keyBy('mascota.nombre');
        $this->assertSame('ingreso', $animales['Brisa']['estado']);
        $this->assertSame('seguimiento', $animales['Nala']['estado']);
        $coco = $animales['Coco']['mascota'];
        $salida = $animales['Coco']['movimientos'][1]['id'];
        $this->get($coco['foto_url'])->assertOk();
        $this->assertNotNull(DB::table('movimientos_refugio')->where('id', $salida)->value('documento'));
        $this->getJson("/api/refugio/animales/{$coco['id']}/salidas/$salida")->assertOk()
            ->assertJsonPath('salida.adopcion', true)->assertJsonPath('historial.0.titulo', 'Revisión antes de la adopción');

        $this->actingAs(User::where('email', 'cuidador@petcare.test')->firstOrFail());
        $this->getJson('/api/refugio')->assertOk()->assertJsonPath('gestor', false)->assertJsonCount(2, 'animales');
        $this->get($animales['Brisa']['mascota']['foto_url'])->assertOk();
        $this->get($coco['foto_url'])->assertNotFound();
        $this->getJson('/api/refugio/cuidadores')->assertForbidden();
    }
}
