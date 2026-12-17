export const permisosMascota = [
  { clave: 'historial', etiqueta: 'Gestionar el historial' },
  { clave: 'tratamientos', etiqueta: 'Gestionar tratamientos' },
  { clave: 'dosis', etiqueta: 'Registrar dosis' },
  { clave: 'agenda', etiqueta: 'Marcar tareas como realizadas' },
] as const;

export type PermisoMascota = (typeof permisosMascota)[number]['clave'];

export function puedeCuidar(
  mascota: { permiso: string; permisos?: PermisoMascota[] } | null | undefined,
  permiso: PermisoMascota,
): boolean {
  return mascota?.permiso === 'propietario' || Boolean(mascota?.permisos?.includes(permiso));
}
