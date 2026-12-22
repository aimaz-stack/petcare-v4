<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\UsuarioResource;
use App\Models\User;
use App\Support\AccesoRefugio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class SesionController
{
    public function registro(Request $request): JsonResponse
    {
        abort_if(Auth::guard('web')->check(), 409, 'Cierra la sesión antes de registrar otra cuenta.');
        $this->normalizarCorreo($request);
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:100'],
            'correo' => ['required', 'email', 'max:254', 'unique:users,email'],
            'contrasena' => ['required', 'string', 'max:72', 'confirmed', Password::min(10)->letters()->numbers()],
            'espacio' => 'nullable|in:personal,refugio',
            'modo_refugio' => 'exclude_unless:espacio,refugio|required|in:crear,unirse',
            'nombre_refugio' => 'exclude_unless:modo_refugio,crear|required|string|max:100',
            'codigo_refugio' => ['exclude_unless:modo_refugio,unirse', 'required', 'string', 'regex:/^[0-9A-Fa-f]{24}$/'],
        ]);
        if (strlen($datos['contrasena']) > 72) {
            throw ValidationException::withMessages(['contrasena' => 'La contraseña no puede superar 72 bytes.']);
        }

        $usuario = DB::transaction(function () use ($datos) {
            $usuario = new User([
                'name' => $datos['nombre'], 'email' => $datos['correo'], 'password' => $datos['contrasena'],
            ]);
            $usuario->espacio = $datos['espacio'] ?? 'personal';
            $usuario->save();
            if ($usuario->espacio === 'refugio') {
                if ($datos['modo_refugio'] === 'crear') {
                    DB::table('refugios')->insert([
                        'gestor_id' => $usuario->id, 'nombre' => $datos['nombre_refugio'],
                        'created_at' => now(), 'updated_at' => now(),
                    ]);
                } else {
                    AccesoRefugio::registrarInvitado($usuario, $datos['codigo_refugio']);
                }
            }

            return $usuario;
        });
        Auth::guard('web')->login($usuario);
        $request->session()->regenerate();

        return response()->json(['usuario' => new UsuarioResource($usuario)], 201);
    }

    public function inicio(Request $request): JsonResponse
    {
        abort_if(Auth::guard('web')->check(), 409, 'Ya hay una sesión iniciada.');
        $this->normalizarCorreo($request);
        $datos = $request->validate([
            'correo' => ['required', 'email', 'max:254'],
            'contrasena' => ['required', 'string', 'max:72'],
            'recordar' => ['nullable', 'boolean'],
        ]);
        Auth::guard('web')->setRememberDuration(30 * 24 * 60);

        if (strlen($datos['contrasena']) > 72 || ! Auth::guard('web')->attempt([
            'email' => $datos['correo'],
            'password' => $datos['contrasena'],
        ], $request->boolean('recordar'))) {
            throw ValidationException::withMessages(['correo' => 'El correo o la contraseña no son correctos.']);
        }

        $request->session()->regenerate();

        return response()->json(new UsuarioResource($request->user()));
    }

    public function yo(Request $request): JsonResponse
    {
        return response()->json(new UsuarioResource($request->user()));
    }

    public function cierre(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    private function normalizarCorreo(Request $request): void
    {
        if (is_string($request->input('correo'))) {
            $request->merge(['correo' => Str::lower($request->input('correo'))]);
        }
    }
}
