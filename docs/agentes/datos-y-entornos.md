# Datos y entornos

| Entorno | Configuración | Datos |
| --- | --- | --- |
| Desarrollo normal | [`compose.yaml`](../../compose.yaml) puede levantar solo PostgreSQL; Laravel en `127.0.0.1:8000` y Angular en `127.0.0.1:4202`. | Base configurada en `backend/.env`. `migrate --seed` crea el esquema y los catálogos iniciales, sin usuarios ni animales ficticios. |
| Instalación para probar casos de uso | [`compose.ejemplos.yaml`](../../compose.ejemplos.yaml) construye Angular y Laravel, y publica la web en `127.0.0.1:8082`. No necesita `backend/.env`. | Base y volúmenes del proyecto `petcare-ejemplos`, separados del arranque normal. |
| Pruebas automatizadas | [`phpunit.xml`](../../backend/phpunit.xml) usa SQLite en memoria por defecto. | Son desechables; no deben usar la base normal ni los volúmenes de ejemplos. |

## Si cambias la carga de ejemplos

- [`DatabaseSeeder.php`](../../backend/database/seeders/DatabaseSeeder.php) contiene los catálogos comunes. No añadas aquí cuentas ni casos ficticios.
- [`EjemplosSeeder.php`](../../backend/database/seeders/EjemplosSeeder.php) prepara Personal y Refugio, usa fechas relativas a la primera carga y no vuelve a sembrar si ya hay usuarios. Fuera de las pruebas exige el entorno `ejemplos` y la base PostgreSQL `petcare_ejemplos`.
- [`arranque-ejemplos.sh`](../../backend/arranque-ejemplos.sh) conserva la clave Laravel en el volumen de archivos, migra la base y ejecuta el seeder antes de arrancar la API. [`nginx.ejemplos.conf`](../../frontend/nginx.ejemplos.conf) sirve Angular y reenvía `/api` y `/sanctum` en el mismo origen.
- Las ilustraciones están en [`seeders/ilustraciones/`](../../backend/database/seeders/ilustraciones/). Se copian al almacenamiento privado durante la carga, no al directorio público de Angular.

## Diagnóstico rápido

- **API inaccesible en desarrollo:** comprueba que Laravel escucha en `8000` y que [`proxy.conf.json`](../../frontend/proxy.conf.json) reenvía `/api` y `/sanctum`. Prueba `GET /api/estado` en el puerto de Angular; `base_de_datos_habilitada` debe ser `true`.
- **Fallo de sesión o CSRF al usar ambos arranques:** abre uno de ellos en otro perfil de navegador. Las cookies pueden compartirse por host aunque cambie el puerto.
- **El entorno de ejemplos no arranca:** desde la raíz, ejecuta `docker compose -f compose.ejemplos.yaml ps` y `docker compose -f compose.ejemplos.yaml logs backend postgres frontend`. No borres volúmenes para diagnosticar: `down` los conserva; `down -v` elimina el contenido.

Los comandos de instalación y los accesos públicos de prueba están en el [README](../../README.md).
