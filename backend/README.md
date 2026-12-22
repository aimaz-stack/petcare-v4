# API de PetCare

Laravel 12, PostgreSQL y sesiones de Laravel Sanctum. La configuración local está en el [README del repositorio](../README.md).

Angular accede a `/api` y `/sanctum` en su propio origen. En desarrollo, el proxy Angular reenvía esas rutas a Laravel. Para un despliegue conectado, sirve Angular y reenvía esas dos rutas al backend desde el mismo origen HTTPS; el document root de Laravel debe ser `backend/public`, no `backend/`. Usa una clave propia, credenciales de base de datos no compartidas, `APP_DEBUG=false` y `SESSION_SECURE_COOKIE=true`. Incluye PostgreSQL y `storage/app/private` en las copias de seguridad.

Las rutas de sesión y datos están en `routes/web.php` para aplicar cookies de sesión y protección CSRF. Para una escritura, el cliente obtiene primero la cookie con `GET /sanctum/csrf-cookie` y envía `X-XSRF-TOKEN`. Laravel comprueba los permisos de propietarios y colaboradores, y acota a los cuidadores al centro y a los animales asignados.

Las pautas conservan versiones y zona horaria. La resolución de una dosis, el saldo y el movimiento de stock se guardan en la misma transacción; las cantidades de stock se almacenan en milésimas enteras. Los documentos de salida conservan una copia de la ficha y los cuidados en el momento de la salida, aunque se corrija la ficha o se produzca un reingreso posterior.

En un despliegue, ejecuta `php artisan schedule:run` cada minuto para que Laravel limpie a diario la papelera vencida. En desarrollo puedes ejecutar la limpieza con `php artisan petcare:limpiar-papelera`. La exportación JSON omite credenciales, códigos de invitación y binarios; las fotografías y los documentos adjuntos se descargan desde su ficha.

## Pruebas

`php artisan test` utiliza SQLite en memoria por defecto. Para comprobar las migraciones, consultas y restricciones en PostgreSQL, crea **una base vacía y desechable** llamada `petcare_test`, con permisos para el usuario de pruebas. Desde `backend/`:

```powershell
$env:DB_CONNECTION = 'pgsql'
$env:DB_DATABASE = 'petcare_test'
php artisan test
```

Las pruebas reinicializan la base configurada: **no las ejecutes contra una base con datos reales**.
