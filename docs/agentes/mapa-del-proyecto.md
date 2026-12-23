# Mapa del proyecto

## Carpetas principales

| Ubicación | Qué contiene |
| --- | --- |
| [`frontend/src/app/`](../../frontend/src/app/) | Rutas, pantallas Angular, cliente de la API y componentes compartidos. |
| [`backend/routes/`](../../backend/routes/) | API autenticada en `web.php`, estado público en `api.php` y tareas programadas en `console.php`. |
| [`backend/app/`](../../backend/app/) | Controladores, modelos, validación, recursos JSON y reglas compartidas de acceso y negocio. |
| [`backend/database/`](../../backend/database/) | Migraciones, fábricas de pruebas y carga inicial de datos. |
| [`backend/tests/Feature/`](../../backend/tests/Feature/) | Pruebas de API, permisos, persistencia y datos de ejemplo. |
| [`frontend/mapa_modulo/`](../../frontend/mapa_modulo/) | Mapa conceptual de entidades para abrir como archivo local; no es un recurso publicado por Angular. |

## Índice por funcionalidad

| Funcionalidad | Punto de entrada Angular | Punto de entrada Laravel |
| --- | --- | --- |
| Registro, sesión y perfil | [`features/auth/`](../../frontend/src/app/features/auth/) | [`SesionController`](../../backend/app/Http/Controllers/Api/SesionController.php), [`CuentaController`](../../backend/app/Http/Controllers/Api/CuentaController.php) |
| Mascotas, fotos y papelera | [`features/pets/`](../../frontend/src/app/features/pets/) | [`MascotaController`](../../backend/app/Http/Controllers/Api/MascotaController.php), [`FotografiaController`](../../backend/app/Http/Controllers/Api/FotografiaController.php), [`LimpiezaPapelera`](../../backend/app/Support/LimpiezaPapelera.php) |
| Historial y emergencia veterinaria | [`features/veterinary-history/`](../../frontend/src/app/features/veterinary-history/), [`features/emergency/`](../../frontend/src/app/features/emergency/) | [`HistorialController`](../../backend/app/Http/Controllers/Api/HistorialController.php), rutas de `contactos-emergencia` en [`web.php`](../../backend/routes/web.php) |
| Agenda, inicio y estadísticas | [`features/calendar/`](../../frontend/src/app/features/calendar/), [`features/dashboard/`](../../frontend/src/app/features/dashboard/) | [`AgendaController`](../../backend/app/Http/Controllers/Api/AgendaController.php) |
| Colaboración personal | [`colaboradores.component.ts`](../../frontend/src/app/features/collaboration/colaboradores.component.ts) | [`ColaboracionController`](../../backend/app/Http/Controllers/Api/ColaboracionController.php), [`AccesoAnimal`](../../backend/app/Support/AccesoAnimal.php) |
| Tratamientos, pautas, dosis y stock | [`features/treatments/`](../../frontend/src/app/features/treatments/), [pantalla Refugio](../../frontend/src/app/features/shelter/refugio.component.ts) | [`TratamientoController`](../../backend/app/Http/Controllers/Api/TratamientoController.php), [`Tratamientos`](../../backend/app/Support/Tratamientos.php) |
| Refugio, cuidadores y adopciones | [`refugio.component.ts`](../../frontend/src/app/features/shelter/refugio.component.ts), [`documento-salida.component.ts`](../../frontend/src/app/features/shelter/documento-salida.component.ts) | [`RefugioController`](../../backend/app/Http/Controllers/Api/RefugioController.php), [`EquipoRefugioController`](../../backend/app/Http/Controllers/Api/EquipoRefugioController.php), [`AccesoRefugio`](../../backend/app/Support/AccesoRefugio.php) |
| Catálogos de especies, razas y medicamentos | [`alta-catalogo.component.ts`](../../frontend/src/app/shared/components/alta-catalogo.component.ts) | [`CatalogoController`](../../backend/app/Http/Controllers/Api/CatalogoController.php), [`DatabaseSeeder`](../../backend/database/seeders/DatabaseSeeder.php) |
| Exportación de cuenta | [`cuenta.component.ts`](../../frontend/src/app/features/auth/cuenta.component.ts) | [`ExportacionController`](../../backend/app/Http/Controllers/Api/ExportacionController.php) |

## Cómo seguir un cambio

1. Si partes de una URL de pantalla, búscala en [`app.routes.ts`](../../frontend/src/app/app.routes.ts). Si partes de un endpoint, comprueba los prefijos y grupos en [`routes/web.php`](../../backend/routes/web.php).
2. Sigue la llamada desde el componente hasta el controlador. Para cambios de datos, revisa [`shared/models/`](../../frontend/src/app/shared/models/), los [recursos JSON](../../backend/app/Http/Resources/) y las [migraciones](../../backend/database/migrations/).
3. Busca el `*.spec.ts` cercano, [`PetCareTest.php`](../../backend/tests/Feature/PetCareTest.php) y, si afecta al arranque con ejemplos, [`EjemplosTest.php`](../../backend/tests/Feature/EjemplosTest.php).

**Ejemplo:** para editar el documento de adopción, revisa `documento-salida.component.ts` y los métodos `estancia` y `salida` de `RefugioController`. La ruta de pantalla es `/refugio/animales/:id/salida/:movimiento`; la API usa `GET /api/refugio/animales/{id}/salidas/{registro}`. Las pruebas de refugio comprueban que el documento conserva la ficha de la salida aunque se edite después.
