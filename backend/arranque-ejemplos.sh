#!/bin/sh
set -eu

cd /app
llave=storage/app/.clave-ejemplos
if [ ! -s "$llave" ]; then
    (umask 077; php artisan key:generate --show --no-ansi > "$llave.tmp" && mv "$llave.tmp" "$llave")
fi
APP_KEY="$(cat "$llave")"
export APP_KEY

php artisan migrate --force
php artisan db:seed --class=EjemplosSeeder --force

cd public
exec php -S 0.0.0.0:8000 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
