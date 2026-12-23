# PetCare V4

Angular en [`frontend/`](frontend/), API Laravel en [`backend/`](backend/) y datos persistentes en PostgreSQL.

## Probar la app ya rellena con Docker

Con Docker Desktop arrancado (o Docker Engine con Compose v2), ejecuta desde la raíz:

```powershell
docker compose -f compose.ejemplos.yaml up -d --build --wait
```

Abre [http://127.0.0.1:8082](http://127.0.0.1:8082). No necesitas instalar PHP, Node ni PostgreSQL en el equipo, ni crear un `.env` para este arranque.

| Cuenta | Correo | Qué probar |
| --- | --- | --- |
| Personal | `personal@petcare.test` | Ámbar, Luna y Milo con ilustraciones, historial, calendario, dosis, aviso de stock y una tarea por confirmar. |
| Ayudante | `ayudante@petcare.test` | Acceso a la agenda de Ámbar, sin acceso a las otras fichas. |
| Gestora de refugio | `refugio@petcare.test` | Panel del centro, tres animales activos, citas, tratamientos y el documento de adopción de Coco en **Salidas**. |
| Cuidador de refugio | `cuidador@petcare.test` | Brisa y Nala, con permisos para consultas y dosis. |

La contraseña de las cuatro cuentas es **`PetCareEjemplos26!`**. Son accesos públicos de prueba: no expongas este arranque a Internet ni cargues datos reales.

Es la misma aplicación, no un simulador. Los ejemplos se cargan al iniciar una base vacía, con fechas relativas al día de la primera carga. Los cambios se guardan en los volúmenes del proyecto `petcare-ejemplos`; parar o reiniciar no los borra ni duplica los ejemplos. Para parar: `docker compose -f compose.ejemplos.yaml down`. Si ejecutas a la vez el arranque normal y el de ejemplos, abre uno en otro perfil de navegador para aislar las cookies.

## Arrancar con Laravel y PostgreSQL

Este arranque es para tus propios datos: no crea cuentas ni animales ficticios y no usa los volúmenes de ejemplos.

Requisitos: Node.js compatible con Angular 21, PHP 8.2 o superior con `pdo_pgsql`, Composer y PostgreSQL. Puedes usar Docker Compose para arrancar solo PostgreSQL.

En la primera instalación, desde la raíz y en PowerShell (si ya existe `backend/.env`, conserva su configuración):

```powershell
Copy-Item backend/.env.example backend/.env
docker compose --env-file backend/.env up -d --wait postgres
cd backend
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=127.0.0.1 --port=8000
```

Si ya tienes PostgreSQL instalado, omite Docker: crea una base y un usuario con permisos sobre ella, y configura `DB_*` en `backend/.env`. En XAMPP, activa `extension=pdo_pgsql` en el `php.ini` que indique `php --ini`. Para aceptar fotografías de hasta 5 MB, configura también `upload_max_filesize=5M` y `post_max_size=8M` o superior.

En otra terminal, desde la raíz:

```powershell
cd frontend
npm ci
npm start
```

Abre [http://127.0.0.1:4202](http://127.0.0.1:4202) y registra una cuenta **Personal** o **Refugio**. No hay cuentas preconfiguradas.

- **Personal:** fichas, historial clínico, fotografías, papelera, agenda, colaboraciones, tratamientos con pautas versionadas, dosis, stock y avisos.
- **Refugio:** crea un centro o únete con un código vinculado a tu correo. La cuenta gestora asigna animales y permisos. Puedes registrar entradas, salidas, adopciones y reingresos, gestionar los cuidados y consultar el documento de entrega guardado al registrar la salida.

Si ya tenías una base PetCare funcionando, aplica las migraciones con `php artisan migrate --seed` desde `backend/`; no necesitas recrear la base ni cambiar su clave.

## Compilación y pruebas

- **Frontend:** `npm run build` para compilar y `npx ng test --watch=false` para probar, desde `frontend/`.
- **Backend:** `php artisan test` desde `backend/`. El [README del backend](backend/README.md) explica cómo ejecutar las pruebas contra una base PostgreSQL desechable.
- **Despliegue:** sirve `frontend/dist/petcare/browser` con redirección de las rutas Angular a `index.html`, y reenvía `/api` y `/sanctum` a Laravel en el mismo origen HTTPS. El proxy de `npm start` es solo para desarrollo.
- **Modelo de datos:** el [mapa de entidades](frontend/mapa_modulo/index.html) se puede abrir como archivo local; no forma parte de la aplicación publicada.
- **Guía para agentes y colaboradores:** empieza por [`AGENTS.md`](AGENTS.md) para localizar código, reglas de edición y pruebas.
