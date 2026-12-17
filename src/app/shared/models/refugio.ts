import { MascotaApi, RegistroSanitario, Tratamiento } from './api';

export const estadosRefugio = [
  { clave: 'ingreso', etiqueta: 'Ingreso' },
  { clave: 'cuarentena', etiqueta: 'Cuarentena' },
  { clave: 'seguimiento', etiqueta: 'Seguimiento' },
  { clave: 'estable', etiqueta: 'Estable' },
] as const;
export type EstadoRefugio = (typeof estadosRefugio)[number]['clave'];
export const permisosRefugio = [
  { clave: 'movimientos', etiqueta: 'Registrar entradas y salidas' },
  { clave: 'consultas', etiqueta: 'Registrar consultas' },
  { clave: 'tratamientos', etiqueta: 'Gestionar tratamientos' },
  { clave: 'dosis', etiqueta: 'Registrar dosis' },
  { clave: 'ficha', etiqueta: 'Editar ficha' },
] as const;
export type PermisoRefugio = (typeof permisosRefugio)[number]['clave'];

export interface MovimientoRefugio {
  id: number;
  tipo: 'entrada' | 'salida';
  fecha: string;
  procedencia_destino: string;
  motivo: string;
  autor: string;
  adopcion?: boolean;
}

export interface AnimalRefugio {
  mascota: MascotaApi;
  estado: EstadoRefugio;
  movimientos: MovimientoRefugio[];
}

export interface AccesoRefugio {
  todos: boolean;
  animal_ids: number[];
  permisos: PermisoRefugio[];
}
export interface CuidadorRefugio extends AccesoRefugio {
  usuario_id: number;
  nombre: string;
  correo: string;
}
export interface VistaRefugio {
  nombre?: string;
  gestor: boolean;
  permisos: PermisoRefugio[];
  animales: AnimalRefugio[];
}

export interface InvitacionRefugio extends AccesoRefugio {
  centro_id: number;
  correo: string;
  codigo: string;
  caduca_en: string;
}
export interface DocumentoSalida {
  mascota: MascotaApi;
  salida: MovimientoRefugio;
  historial: RegistroSanitario[];
  tratamientos: Tratamiento[];
}

/** Un movimiento posterior el mismo día se guarda después del anterior. */
export function presenteEn(animal: AnimalRefugio, fecha?: string): boolean {
  const movimientos = fecha
    ? animal.movimientos.filter((m) => m.fecha <= fecha)
    : animal.movimientos;
  return movimientos.at(-1)?.tipo === 'entrada';
}
