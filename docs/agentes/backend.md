# Backend · Laravel

## Rutas, sesión y acceso

- [`routes/web.php`](../../backend/routes/web.php) contiene `/api/registro`, `/api/inicio-sesion` y las rutas de datos. El grupo `web` aporta sesión y CSRF; la sección privada añade `auth:sanctum`. Mantén este flujo al añadir endpoints con sesión.
- [`routes/api.php`](../../backend/routes/api.php) expone `GET /api/estado`. La configuración de aplicación y excepciones está en [`bootstrap/app.php`](../../backend/bootstrap/app.php).
- [`AccesoAnimal`](../../backend/app/Support/AccesoAnimal.php) centraliza visibilidad y permisos en Personal. [`AccesoRefugio`](../../backend/app/Support/AccesoRefugio.php) acota el centro, las asignaciones del cuidador y la estancia del animal. Reutiliza estos filtros antes de leer o escribir una ficha.

## Dónde hacer cada cambio

| Cambio | Lugar |
| --- | --- |
| Reglas de entrada | [`Http/Requests/`](../../backend/app/Http/Requests/) y validaciones del controlador correspondiente. |
| Formato de respuesta | [`Http/Resources/`](../../backend/app/Http/Resources/) o construcción explícita del JSON en el controlador; comprueba el consumidor Angular. |
| Esquema y relaciones | [`database/migrations/`](../../backend/database/migrations/) y [`Models/`](../../backend/app/Models/). Para modificar una base ya instalada, añade una migración en vez de reescribir una aplicada. |
| Cambios clínicos y operativos auditados | [`Auditoria`](../../backend/app/Support/Auditoria.php) y el flujo existente del controlador. |
| Fotografías, adjuntos y limpieza | [`config/filesystems.php`](../../backend/config/filesystems.php), controladores de foto e historial, [`routes/console.php`](../../backend/routes/console.php). |

## Invariantes que conviene probar

- Una ficha personal no pertenece a un refugio. En Refugio, un cuidador no puede acceder a animales fuera de su asignación; comprueba también el acceso directo a fotos y documentos.
- Las pautas de tratamiento están versionadas. Dosis, saldo y movimientos de stock se actualizan en una transacción; las cantidades de stock usan milésimas enteras. Conserva la zona horaria al calcular las ocurrencias.
- Un documento de salida es una copia del momento de la salida, no la ficha actual. Los adjuntos y fotos se sirven mediante rutas autorizadas, no desde una carpeta pública.

Ver [pruebas](pruebas.md) para elegir entre SQLite en memoria y PostgreSQL desechable.
