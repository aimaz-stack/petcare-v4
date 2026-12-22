export interface Raza {
  id: number;
  especie_id: number;
  nombre: string;
}
export interface Medicamento {
  id: number;
  nombre: string;
  principio_activo: string | null;
  formato: string;
  unidades_por_envase: number | null;
}
export const formatosMedicamento = [
  'comprimidos',
  'ml',
  'gotas',
  'pipetas',
  'sobres',
  'cápsulas',
  'unidades',
];

export interface MovimientoStock {
  id: number;
  cantidad: number;
  fecha: string;
  motivo: string;
  autor: string;
  resolucion_id?: number;
}
export interface StockTratamiento {
  dias_antelacion_aviso: number | null;
  movimientos: MovimientoStock[];
  resoluciones_incluidas_en_saldo?: number[];
}
export interface ResumenStock {
  unidades_disponibles: number;
  fecha_agotamiento_estimada: string | null;
  fecha_aviso: string | null;
  alerta: boolean;
}
export const cantidadStock = (n: number) => Math.round(n * 1000) / 1000;
