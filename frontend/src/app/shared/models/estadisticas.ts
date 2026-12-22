import { Evento } from './api';

export interface ActividadSanitaria {
  mascota_id: number;
  tipo: 'consulta' | 'dosis';
  fecha: string;
}

export interface DatosEstadisticas {
  cuidados: Evento[];
  registros: ActividadSanitaria[];
  limitado?: boolean;
}

export function sumarDias(fecha: string, dias: number): string {
  const dia = new Date(`${fecha}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

export function intervalos(desde: string, dias: number) {
  const paso = Math.ceil(dias / 7);
  return Array.from({ length: Math.ceil(dias / paso) }, (_, i) => ({
    inicio: sumarDias(desde, i * paso),
    fin: sumarDias(desde, Math.min(dias - 1, (i + 1) * paso - 1)),
  }));
}

export const etiquetaDia = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
