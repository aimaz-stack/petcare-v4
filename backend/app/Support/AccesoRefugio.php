<?php

namespace App\Support;

use App\Models\Animal;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AccesoRefugio
{
    public const PERMISOS = ['movimientos', 'consultas', 'tratamientos', 'dosis', 'ficha'];

    public static function paraUsuario(User $usuario): ?object
    {
        if ($usuario->espacio !== 'refugio') {
            return null;
        }
        $centro = DB::table('refugios')->where('gestor_id', $usuario->id)->first();
        if ($centro) {
            return (object) [
                'id' => $centro->id, 'nombre' => $centro->nombre, 'gestor_id' => $centro->gestor_id,
                'gestor' => true, 'todos' => true, 'cuidador_id' => null, 'permisos' => self::PERMISOS,
            ];
        }
        $acceso = DB::table('cuidadores_refugio as c')->join('refugios as r', 'r.id', '=', 'c.refugio_id')
            ->where('c.usuario_id', $usuario->id)->first([
                'r.id', 'r.nombre', 'r.gestor_id', 'c.todos', 'c.permisos', 'c.id as cuidador_id',
            ]);
        if ($acceso) {
            $acceso->permisos = json_decode($acceso->permisos, true, flags: JSON_THROW_ON_ERROR);
            $acceso->gestor = false;
        }

        return $acceso;
    }

    public static function contexto(Request $request): ?object
    {
        if (! $request->attributes->has('acceso_refugio')) {
            $request->attributes->set('acceso_refugio', self::paraUsuario($request->user()));
        }

        return $request->attributes->get('acceso_refugio');
    }

    public static function animales(Request $request): Builder
    {
        $acceso = self::contexto($request);
        if (! $acceso) {
            return Animal::query()->whereRaw('1 = 0');
        }

        return Animal::query()->where('refugio_id', $acceso->id)->when(! $acceso->todos,
            fn ($q) => $q->whereIn('id', DB::table('asignaciones_refugio')->where('cuidador_id', $acceso->cuidador_id)->select('animal_id'))
        );
    }

    public static function presente(Animal $animal, ?string $fecha = null): bool
    {
        return DB::table('movimientos_refugio')->where('animal_id', $animal->id)
            ->when($fecha, fn ($q) => $q->where('fecha', '<=', $fecha))
            ->orderByDesc('fecha')->latest('id')->value('tipo') === 'entrada';
    }

    public static function exigirPresencia(Animal $animal): void
    {
        if ($animal->refugio_id !== null && ! self::presente($animal)) {
            throw ValidationException::withMessages(['animal' => 'El animal debe estar en el refugio para registrar cuidados.']);
        }
    }

    public static function estancia(int $animal, ?iterable $movimientos = null): \Closure
    {
        $movimientos ??= DB::table('movimientos_refugio')->where('animal_id', $animal)->orderBy('fecha')->orderBy('id')->get(['tipo', 'fecha']);

        return static function (string $fecha) use ($movimientos): bool {
            $entrada = false;
            foreach ($movimientos as $m) {
                if ($m->fecha > $fecha) {
                    break;
                }
                $entrada = $m->tipo === 'entrada';
            }

            return $entrada;
        };
    }

    public static function registrarInvitado(User $usuario, string $codigo): void
    {
        $hash = hash('sha256', strtoupper($codigo));
        $centro = DB::table('invitaciones_refugio')->where('codigo_hash', $hash)->value('refugio_id');
        // El gestor cancela/emite códigos bajo el mismo bloqueo del centro.
        if ($centro) {
            DB::table('refugios')->where('id', $centro)->lockForUpdate()->first();
        }
        $invitacion = DB::table('invitaciones_refugio')->where('codigo_hash', $hash)->lockForUpdate()->first();
        if (! $invitacion || $invitacion->correo !== $usuario->email || $invitacion->usado_en || $invitacion->cancelado_en
            || now()->gte(Carbon::parse($invitacion->caduca_en, 'UTC'))) {
            throw ValidationException::withMessages(['codigo_refugio' => 'El código no está disponible para este correo.']);
        }
        $id = DB::table('cuidadores_refugio')->insertGetId([
            'refugio_id' => $invitacion->refugio_id, 'usuario_id' => $usuario->id, 'todos' => $invitacion->todos,
            'permisos' => $invitacion->permisos,
        ]);
        self::asignar($id, $invitacion->refugio_id, json_decode($invitacion->animal_ids, true, flags: JSON_THROW_ON_ERROR));
        DB::table('invitaciones_refugio')->where('id', $invitacion->id)->update(['usado_en' => now()]);
    }

    public static function asignar(int $cuidador, int $refugio, array $ids): void
    {
        $validos = DB::table('animales')->where('refugio_id', $refugio)->whereNull('deleted_at')->whereIn('id', $ids)->pluck('id');
        DB::table('asignaciones_refugio')->where('cuidador_id', $cuidador)->delete();
        if ($validos->isNotEmpty()) {
            DB::table('asignaciones_refugio')->insert(
                $validos->map(fn ($id) => ['cuidador_id' => $cuidador, 'animal_id' => $id])->all()
            );
        }
    }
}
