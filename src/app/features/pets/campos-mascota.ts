import { Campo } from '../../shared/components/formulario-campos.component';
import { DatosFormulario, Especie } from '../../shared/models/api';
import { Raza } from '../../shared/models/catalogos';
export const opciones = (valores: string[]) => valores.map((valor) => ({ valor, etiqueta: valor }));
const rango = (limite: number, desde = 1) =>
  Array.from({ length: Math.max(0, limite - desde + 1) }, (_, i) => desde + i);
const numericas = (ns: number[]) => ns.map((valor) => ({ valor, etiqueta: String(valor) }));
export function camposCatalogos(especies: Especie[], razas: Raza[]): Campo[] {
  return [
    {
      clave: 'especie_id',
      etiqueta: 'Especie',
      tipo: 'select',
      requerido: true,
      opciones: especies.map((e) => ({ valor: e.id, etiqueta: e.nombre })),
      accion: '+ Añadir especie',
      limpiarAlCambiar: ['raza_id', 'otra_especie'],
    },
    {
      clave: 'otra_especie',
      etiqueta: '¿Qué especie es?',
      requerido: true,
      max: 80,
      visible: (d) => especies.find((e) => e.id === Number(d['especie_id']))?.codigo === 'otra',
    },
    {
      clave: 'raza_id',
      etiqueta: 'Raza',
      tipo: 'select',
      accion: '+ Añadir raza',
      visible: (d) => !!d['especie_id'],
      opcionesDinamicas: (d) =>
        razas
          .filter((r) => r.especie_id === Number(d['especie_id']))
          .map((r) => ({ valor: r.id, etiqueta: r.nombre })),
    },
  ];
}
export function camposMascota(especies: Especie[], razas: Raza[] = []): Campo[] {
  return [
    { clave: 'nombre', etiqueta: 'Nombre', requerido: true, max: 30 },
    ...camposCatalogos(especies, razas),
    {
      clave: 'sexo',
      etiqueta: 'Sexo',
      tipo: 'select',
      opciones: opciones(['macho', 'hembra', 'desconocido']),
    },
    {
      clave: 'anio_nacimiento',
      etiqueta: 'Año de nacimiento',
      tipo: 'select',
      opciones: numericas(rango(new Date().getFullYear(), 1950).reverse()),
      limpiarAlCambiar: ['mes_nacimiento', 'dia_nacimiento'],
    },
    {
      clave: 'mes_nacimiento',
      etiqueta: 'Mes de nacimiento',
      tipo: 'select',
      opciones: numericas(rango(12)),
      visible: (d) => !!d['anio_nacimiento'],
      limpiarAlCambiar: ['dia_nacimiento'],
    },
    {
      clave: 'dia_nacimiento',
      etiqueta: 'Día de nacimiento',
      tipo: 'select',
      opcionesDinamicas: (d) =>
        numericas(
          rango(
            new Date(
              Date.UTC(Number(d['anio_nacimiento']), Number(d['mes_nacimiento']), 0),
            ).getUTCDate(),
          ),
        ),
      visible: (d) => !!d['anio_nacimiento'] && !!d['mes_nacimiento'],
    },
    {
      clave: 'peso_actual_kg',
      etiqueta: 'Peso actual (kg)',
      tipo: 'number',
      min: 0.001,
      paso: 0.001,
      max: 9999,
    },
    {
      clave: 'esterilizacion',
      etiqueta: 'Esterilización',
      tipo: 'select',
      requerido: true,
      opciones: opciones(['si', 'no', 'desconocido']),
    },
    { clave: 'microchip', etiqueta: 'Microchip', max: 30 },
    { clave: 'color_caracteristicas', etiqueta: 'Color y características', max: 150 },
    { clave: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea', max: 1000 },
    {
      clave: 'condiciones_cronicas',
      etiqueta: 'Condiciones crónicas relevantes',
      tipo: 'textarea',
      max: 500,
    },
    { clave: 'clinica_habitual', etiqueta: 'Clínica veterinaria habitual', max: 150 },
    { clave: 'telefono_clinica', etiqueta: 'Teléfono de la clínica', max: 25 },
  ];
}
export function normalizarMascota(datos: DatosFormulario): DatosFormulario {
  const d = { ...datos };
  if (!d['anio_nacimiento']) d['mes_nacimiento'] = null;
  if (!d['mes_nacimiento']) d['dia_nacimiento'] = null;
  d['precision_nacimiento'] = d['dia_nacimiento']
    ? 'exacta'
    : d['mes_nacimiento']
      ? 'mes_anio'
      : d['anio_nacimiento']
        ? 'anio'
        : 'desconocida';
  return d;
}
