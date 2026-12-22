<?php

namespace App\Support;

use App\Models\Animal;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

class AccesoAnimal
{
    public const PERMISOS_CONECTADOS = ['historial', 'agenda', 'tratamientos', 'dosis'];

    public static function contexto(Request $request): Builder
    {
        return $request->is('api/refugio/*') ? AccesoRefugio::animales($request) : self::visibles($request);
    }

    public static function titularCatalogo(Request $request): int
    {
        return AccesoRefugio::contexto($request)?->gestor_id ?? $request->user()->id;
    }

    public static function puedeAdministrar(Animal $animal, Request $request): bool
    {
        return $animal->refugio_id !== null
            ? AccesoRefugio::contexto($request)?->gestor === true
            : $animal->propietario_id === $request->user()->id;
    }

    public static function propios(Request $request): Builder
    {
        return Animal::query()->where('propietario_id', $request->user()->id);
    }

    public static function visibles(Request $request): Builder
    {
        $usuario = $request->user()->id;

        return Animal::query()->whereNull('refugio_id')->where(fn (Builder $q) => $q
            ->where('propietario_id', $usuario)
            ->orWhereHas('colaboraciones', fn (Builder $q) => $q->where('usuario_id', $usuario))
        );
    }

    public static function permisos(Animal $animal, int $usuario): array
    {
        if ($animal->refugio_id !== null) {
            // El llamador ya debe haber acotado el animal por centro y asignación.
            $actor = User::find($usuario);
            $refugio = $actor ? AccesoRefugio::paraUsuario($actor) : null;
            if ($refugio?->id !== $animal->refugio_id) {
                return [];
            }

            return array_values(array_unique([...$refugio->permisos, ...(in_array('consultas', $refugio->permisos, true) ? ['historial', 'agenda'] : [])]));
        }
        if ($animal->propietario_id === $usuario) {
            return self::PERMISOS_CONECTADOS;
        }

        return ($animal->relationLoaded('miColaboracion')
            ? $animal->getRelation('miColaboracion')
            : $animal->colaboraciones()->where('usuario_id', $usuario)->first()
        )?->permisos ?? [];
    }

    public static function comprobar(Animal $animal, Request $request, string $permiso): void
    {
        abort_unless(in_array($permiso, self::permisos($animal, $request->user()->id), true), 403, 'No tienes permiso para realizar este cambio.');
    }
}
