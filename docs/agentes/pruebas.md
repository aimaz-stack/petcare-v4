# Pruebas y revisión de cambios

## Comandos

Desde `frontend/`, con las dependencias instaladas:

```powershell
npm run build
npx ng test --watch=false
```

Desde `backend/`, con las dependencias de desarrollo instaladas:

```powershell
php artisan test
php artisan test --filter=EjemplosTest
```

La suite Laravel usa SQLite en memoria por defecto, salvo que el entorno lo sobrescriba. Si cambias SQL, migraciones, restricciones o comportamiento de fechas, comprueba también PostgreSQL según el [README del backend](../../backend/README.md). Antes de ejecutar la suite con PostgreSQL, confirma host, puerto, credenciales y que `DB_DATABASE` y cualquier `DB_URL` apunten únicamente a una base desechable: `RefreshDatabase` modifica su esquema.

## Qué prueba ampliar

| Si cambias… | Añade o actualiza… |
| --- | --- |
| Una interacción en pantalla | Un `*.spec.ts` junto a la funcionalidad; usa `RouterTestingHarness` para flujos de navegación y respuestas simuladas de `ServicioApi` cuando corresponda. |
| Sesión HTTP, cookies, CSRF o falta de conexión | [`servicio-api.spec.ts`](../../frontend/src/app/core/services/servicio-api.spec.ts), que comprueba las peticiones sin levantar Laravel. |
| Rutas, validaciones, permisos o persistencia | [`PetCareTest.php`](../../backend/tests/Feature/PetCareTest.php). Cubre el acceso permitido y, cuando corresponda, el acceso denegado desde otra cuenta o centro. |
| Semillas, ilustraciones o separación de entornos | [`EjemplosTest.php`](../../backend/tests/Feature/EjemplosTest.php). Comprueba que el arranque normal sigue sin usuarios de ejemplo y que repetir la carga no duplica ni pisa cambios. |
| Documento de adopción | [`refugio.spec.ts`](../../frontend/src/app/features/shelter/refugio.spec.ts) para navegación y presentación, y `PetCareTest.php` para permisos y conservación del documento. |

Si modificas Docker o el proxy, arranca el entorno de ejemplos y comprueba `/api/estado`, el inicio de sesión y una pantalla de cada espacio en `127.0.0.1:8082`. Las suites por separado no sustituyen esta comprobación. En la entrega, indica qué ejecutaste y qué quedó sin verificar.
