import { inject } from '@angular/core';
import { CanActivateFn, PRIMARY_OUTLET, Router } from '@angular/router';
import { ServicioAplicacion } from '../services/servicio-aplicacion';

export const sesionGuard: CanActivateFn = async (_ruta, estado) => {
  const app = inject(ServicioAplicacion);
  const router = inject(Router);
  await app.inicializar();
  const usuario = app.usuario();
  if (!usuario) return router.createUrlTree(['/acceso'], { queryParams: { volver: estado.url } });
  const seccion =
    router.parseUrl(estado.url).root.children[PRIMARY_OUTLET]?.segments[0]?.path ?? '';
  if (seccion === 'refugio' && app.espacio() !== 'refugio')
    return router.createUrlTree(['/inicio']);
  if (
    app.espacio() === 'refugio' &&
    [
      'inicio',
      'mascotas',
      'emergencia',
      'historial',
      'tratamientos',
      'calendario',
      'colaboradores',
    ].includes(seccion)
  )
    return router.createUrlTree(['/refugio']);
  return true;
};
