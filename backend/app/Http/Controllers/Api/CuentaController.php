<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\UsuarioResource;
use App\Models\Animal;
use App\Models\User;
use App\Support\AccesoRefugio;
use App\Support\LimpiezaPapelera;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class CuentaController
{
    public function perfil(Request $request): JsonResponse
    {
        if (is_string($request->input('correo'))) {
            $request->merge(['correo' => Str::lower($request->input('correo'))]);
        }
        $usuario = $request->user();
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:100'],
            'correo' => ['required', 'email', 'max:254', Rule::unique('users', 'email')->ignore($usuario)],
            'telefono_emergencia' => ['nullable', 'string', 'max:25'],
            'contrasena_actual' => ['required', 'string', 'max:72', 'current_password:web'],
        ]);
        if ($usuario->email !== $datos['correo']) {
            $usuario->email_verified_at = null;
        }
        $usuario->name = $datos['nombre'];
        $usuario->email = $datos['correo'];
        $usuario->telefono_emergencia = $datos['telefono_emergencia'] ?? null;
        $usuario->save();

        return response()->json(new UsuarioResource($usuario));
    }

    public function contrasena(Request $request): Response
    {
        $datos = $request->validate([
            'contrasena_actual' => ['required', 'string', 'max:72', 'current_password:web'],
            'contrasena' => ['required', 'string', 'max:72', 'confirmed', Password::min(10)->letters()->numbers()],
        ]);
        if (strlen($datos['contrasena']) > 72) {
            throw ValidationException::withMessages(['contrasena' => 'La contraseña no puede superar 72 bytes.']);
        }
        $usuario = $request->user();
        DB::transaction(function () use ($usuario, $datos) {
            $usuario->password = $datos['contrasena'];
            $usuario->remember_token = null;
            $usuario->save();
            $this->borrarSesiones($usuario);
        });
        $request->session()->regenerate(true);

        return response()->noContent();
    }

    public function eliminar(Request $request): Response
    {
        $request->validate(['contrasena_actual' => ['required', 'string', 'max:72', 'current_password:web']]);
        $usuario = $request->user();
        $rutas = DB::transaction(function () use ($usuario) {
            $refugio = DB::table('refugios')->where('gestor_id', $usuario->id)->lockForUpdate()->first();
            $animales = Animal::withTrashed()->where(
                $refugio ? 'refugio_id' : 'propietario_id', $refugio?->id ?? $usuario->id
            )->lockForUpdate()->get();
            if ($refugio && $animales->contains(fn (Animal $animal) => AccesoRefugio::presente($animal))) {
                throw ValidationException::withMessages(['animales' => 'Primero registra la salida de los animales que están en el refugio.']);
            }
            if (! $refugio && $animales->contains(fn (Animal $animal) => ! $animal->trashed())) {
                throw ValidationException::withMessages(['mascotas' => 'Primero elimina las mascotas activas de tu cuenta.']);
            }
            $rutas = [];
            foreach ($animales as $animal) {
                $rutas = [...$rutas, ...LimpiezaPapelera::rutas($animal)];
                $animal->forceDelete();
            }
            if ($refugio) {
                DB::table('refugios')->where('id', $refugio->id)->delete();
            }
            DB::table('razas')->where('usuario_id', $usuario->id)->delete();
            DB::table('especies')->where('usuario_id', $usuario->id)->delete();
            $this->borrarSesiones($usuario);
            $usuario->delete();

            return $rutas;
        });
        Auth::guard('web')->logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        Storage::disk('local')->delete($rutas);

        return response()->noContent();
    }

    private function borrarSesiones(User $usuario): void
    {
        if (config('session.driver') === 'database') {
            DB::connection(config('session.connection'))->table(config('session.table'))->where('user_id', $usuario->id)->delete();
        }
    }
}
