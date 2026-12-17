import {
  Auditoria,
  Codigo,
  Colaborador,
  Especie,
  MascotaApi,
  RegistroSanitario,
  Resolucion,
  Tratamiento,
  Usuario,
  fechaLocal,
} from '../../shared/models/api';
import {
  AccesoRefugio,
  AnimalRefugio,
  DocumentoSalida,
  InvitacionRefugio,
  estadosRefugio,
} from '../../shared/models/refugio';
import { Medicamento, Raza } from '../../shared/models/catalogos';

export interface CuentaLocal {
  usuario: Usuario;
  sal: string;
  hash: string;
}
export interface AgendaLocal {
  id: number;
  mascota_id: number;
  tipo: 'citas' | 'tareas';
  titulo: string;
  estado: string;
  fecha_hora_inicio?: string;
  fecha_hora_programada?: string;
  [campo: string]: unknown;
}
export interface CodigoLocal extends Codigo {
  mascota_id: number;
  codigo: string;
}
export interface ResolucionLocal extends Resolucion {
  tratamiento_id: number;
  version_tratamiento_id: number;
  fecha_hora_programada: string;
}
export const refugioDemoId = -1;
export const cuidadorRefugioDemoId = -2;
export interface CentroLocal {
  id: number;
  gestor_id: number;
  nombre: string;
}
export interface CuidadorLocal extends AccesoRefugio {
  usuario_id: number;
  centro_id?: number;
}
export interface DatosDemo {
  version: 1;
  siguienteId: number;
  cuentas: CuentaLocal[];
  mascotas: MascotaApi[];
  historial: RegistroSanitario[];
  tratamientos: Tratamiento[];
  agenda: AgendaLocal[];
  resoluciones: ResolucionLocal[];
  codigos: CodigoLocal[];
  colaboradores: (Colaborador & { mascota_id: number })[];
  auditoria: (Auditoria & { mascota_id: number })[];
  refugio: {
    centros?: CentroLocal[];
    animales: (AnimalRefugio & { centro_id?: number })[];
    cuidadores: CuidadorLocal[];
    invitaciones?: InvitacionRefugio[];
    documentos?: DocumentoSalida[];
  };
  catalogos?: { especies: Especie[]; razas: Raza[]; medicamentos: Medicamento[] };
  ejemplos_ampliados?: boolean;
}
export function cuidadorDemo(): CuentaLocal {
  return {
    usuario: {
      id: 2,
      nombre: 'Colaborador de prueba',
      correo: 'cuidador',
      espacio: 'personal',
    },
    sal: '',
    hash: '',
  };
}
/** Conserva los registros existentes; los dos perfiles del centro reciben identidades propias. */
export function separarRefugioDemo(d: DatosDemo): boolean {
  if (d.refugio.centros) return false;
  d.refugio.centros = [
    { id: refugioDemoId, gestor_id: refugioDemoId, nombre: 'Refugio de prueba' },
  ];
  for (const [id, nombre, correo] of [
    [refugioDemoId, 'Gestor del refugio de prueba', 'refugio'],
    [cuidadorRefugioDemoId, 'Cuidador de prueba', 'cuidador-refugio'],
  ] as const) {
    d.cuentas.push({
      usuario: {
        id,
        nombre,
        correo,
        espacio: 'refugio',
      },
      sal: '',
      hash: '',
    });
  }
  const animales = new Set(d.refugio.animales.map((a) => a.mascota.id));
  for (const a of d.refugio.animales) {
    a.centro_id = refugioDemoId;
    a.mascota.propietario_id = refugioDemoId;
  }
  for (const c of d.refugio.cuidadores) {
    c.centro_id = refugioDemoId;
    if (c.usuario_id === 2) c.usuario_id = cuidadorRefugioDemoId;
  }
  const identidadRefugio = (id: number) =>
    id === 1 ? refugioDemoId : id === 2 ? cuidadorRefugioDemoId : id;
  for (const h of d.historial.filter((h) => animales.has(h.mascota_id)))
    h.creado_por_id = identidadRefugio(h.creado_por_id);
  const tratamientos = d.tratamientos.filter((t) => animales.has(t.mascota_id));
  const idsTratamientos = new Set(tratamientos.map((t) => t.id));
  for (const t of tratamientos) t.creado_por_id = identidadRefugio(t.creado_por_id);
  for (const r of d.resoluciones.filter((r) => idsTratamientos.has(r.tratamiento_id))) {
    r.registrado_por_id = identidadRefugio(r.registrado_por_id);
    if (r.realizado_por_usuario_id != null)
      r.realizado_por_usuario_id = identidadRefugio(r.realizado_por_usuario_id);
  }
  for (const a of d.agenda.filter((a) => animales.has(a.mascota_id))) {
    for (const campo of ['responsable_id', 'realizado_por_ayudante_id', 'completado_por_id']) {
      const id = a[campo];
      if (typeof id === 'number') a[campo] = identidadRefugio(id);
    }
  }
  // Los traspasos pendientes del modelo anterior ya no tienen un flujo de aceptación.
  delete (d.refugio as { adopciones?: unknown }).adopciones;
  return true;
}
export function prepararRefugio(
  d: Omit<DatosDemo, 'refugio'> & { refugio?: DatosDemo['refugio'] },
): DatosDemo {
  if (d.refugio) return { ...d, refugio: d.refugio };
  const dia = (n: number) => {
    const f = new Date();
    f.setDate(f.getDate() + n);
    return fechaLocal(f);
  };
  const hora = (n: number, h: string) => new Date(`${dia(n)}T${h}:00`).toISOString();
  const nombres = [
    'Brisa',
    'Nala',
    'Coco',
    'Pipa',
    'Menta',
    'Trufa',
    'Oliva',
    'Sol',
    'Río',
    'Nube',
    'Lima',
    'Duna',
    'Avellana',
    'Loto',
    'Castaña',
    'Mora',
  ];
  const animales = nombres.map((nombre, i): AnimalRefugio => {
    const especie = ESPECIES_DEMO[i % 4];
    return {
      mascota: { ...mascotaVacia(d.siguienteId++, 1), nombre, especie, especie_id: especie.id },
      estado: estadosRefugio[i % estadosRefugio.length].clave,
      movimientos: [
        {
          id: d.siguienteId++,
          tipo: 'entrada',
          fecha: dia(-44 + i * 2),
          procedencia_destino: 'Centro de acogida de ejemplo',
          motivo: 'Acogida ficticia',
          autor: 'Usuario de prueba',
        },
        ...(i % 5 === 4
          ? [
              {
                id: d.siguienteId++,
                tipo: 'salida' as const,
                fecha: dia(-17 + i),
                procedencia_destino: 'Destino de ejemplo',
                motivo: 'Traslado ficticio',
                autor: 'Usuario de prueba',
              },
            ]
          : []),
      ],
    };
  });
  d.cuentas.push(cuidadorDemo());
  if (d.mascotas.some((m) => m.id === 2)) {
    d.colaboradores.push({
      mascota_id: 2,
      usuario_id: 2,
      nombre: 'Cuidador de prueba',
      permiso: 'ayudante',
      permisos: [],
    });
  }
  const refugio: DatosDemo['refugio'] = {
    animales,
    cuidadores: [
      {
        usuario_id: 2,
        todos: false,
        animal_ids: [animales[0].mascota.id, animales[1].mascota.id],
        permisos: ['consultas', 'dosis'],
      },
    ],
  };
  for (const [i, { mascota }] of animales.slice(0, 8).entries()) {
    d.historial.push({
      id: d.siguienteId++,
      mascota_id: mascota.id,
      clase: 'consultas',
      titulo: 'Revisión de acogida',
      fecha: dia(-14 + i),
      fecha_consulta: dia(-14 + i),
      motivo: 'Revisión de acogida',
      observaciones: 'Seguimiento ficticio.',
      creado_por_id: 1,
      autor: 'Usuario de prueba',
      puede_editar: true,
    });
    if (i > 3) continue;
    const version = {
      id: d.siguienteId++,
      numero_version: 1,
      indicaciones: 'Cuidado ficticio de ejemplo.',
      cantidad: null,
      unidad: null,
      fecha_inicio: dia(-5),
      fecha_fin: dia(9),
      tipo_frecuencia: 'diaria',
      horarios: ['10:00'],
      dias_semana: null,
      intervalo_horas: null,
      ancla_en: null,
      hora_inicio: null,
      vigor_desde_en: `${dia(-5)}T00:00:00.000Z`,
      vigor_hasta_en: null,
      prescriptor: null,
      observaciones: null,
      motivo_cambio: null,
    };
    d.tratamientos.push({
      id: d.siguienteId++,
      mascota_id: mascota.id,
      nombre: 'Cuidado diario de ejemplo',
      tipo: 'cuidado',
      estado: 'en_curso',
      creado_por_id: 1,
      version_actual: version,
      versiones: [version],
    });
    d.agenda.push({
      id: d.siguienteId++,
      mascota_id: mascota.id,
      tipo: 'citas',
      titulo: 'Revisión de seguimiento',
      estado: 'programada',
      fecha_hora_inicio: hora(i + 1, '12:00'),
    });
  }
  return { ...d, refugio };
}
export const ESPECIES_DEMO: Especie[] = [
  { id: 1, nombre: 'Perro', codigo: 'perro' },
  { id: 2, nombre: 'Gato', codigo: 'gato' },
  { id: 3, nombre: 'Conejo', codigo: 'conejo' },
  { id: 4, nombre: 'Ave', codigo: 'ave' },
  { id: 5, nombre: 'Roedor', codigo: 'roedor' },
  { id: 6, nombre: 'Reptil', codigo: 'reptil' },
  { id: 7, nombre: 'Otra', codigo: 'otra' },
];
export function catalogosDemo(d: DatosDemo): NonNullable<DatosDemo['catalogos']> {
  if (d.catalogos) return d.catalogos;
  const especies = ESPECIES_DEMO.map((e) => ({ ...e }));
  const razas: Raza[] = [];
  for (const [especie_id, nombres] of [
    [1, ['Mestiza', 'Labrador retriever', 'Galgo español', 'Podenco']],
    [2, ['Europeo', 'Mestiza', 'Siamés']],
    [3, ['Belier', 'Mestizo / Sin raza definida']],
    [4, ['Ninfa', 'Sin raza definida']],
  ] as const)
    for (const nombre of nombres) razas.push({ id: d.siguienteId++, especie_id, nombre });
  const medicamentos: Medicamento[] = [
    {
      id: d.siguienteId++,
      nombre: 'Producto ficticio A',
      principio_activo: null,
      formato: 'comprimidos',
      unidades_por_envase: 14,
    },
    {
      id: d.siguienteId++,
      nombre: 'Producto ficticio B',
      principio_activo: null,
      formato: 'ml',
      unidades_por_envase: 50,
    },
  ];
  for (const mascota of [...d.mascotas, ...d.refugio.animales.map((a) => a.mascota)]) {
    if (!mascota.raza || mascota.raza_id) continue;
    let raza = razas.find(
      (r) =>
        r.especie_id === mascota.especie_id &&
        r.nombre.toLowerCase() === mascota.raza!.trim().toLowerCase(),
    );
    if (!raza) {
      raza = { id: d.siguienteId++, especie_id: mascota.especie_id, nombre: mascota.raza.trim() };
      razas.push(raza);
    }
    mascota.raza_id = raza.id;
  }
  return (d.catalogos = { especies, razas, medicamentos });
}
export function mascotaVacia(id: number, propietario: number): MascotaApi {
  return {
    id,
    nombre: '',
    especie_id: 1,
    especie: ESPECIES_DEMO[0],
    otra_especie: null,
    propietario_id: propietario,
    permiso: 'propietario',
    numero_propietarios: 1,
    foto_url: null,
    raza: null,
    sexo: null,
    precision_nacimiento: 'desconocida',
    anio_nacimiento: null,
    mes_nacimiento: null,
    dia_nacimiento: null,
    peso_actual_kg: null,
    esterilizacion: 'desconocido',
    microchip: null,
    color_caracteristicas: null,
    observaciones: null,
    eliminado_en: null,
  };
}
export function crearDatosDemo(): DatosDemo {
  const dia = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return fechaLocal(d);
  };
  const hora = (n: number, h: string) => new Date(`${dia(n)}T${h}:00`).toISOString();
  const tramo = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Madrid',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(new Date(`${dia(-1)}T12:00Z`))
    .find((p) => p.type === 'timeZoneName')?.value;
  const dosisAyer = new Date(
    Date.parse(`${dia(-1)}T19:00Z`) - Number(tramo?.slice(3) || 0) * 3600000,
  ).toISOString();
  const luna = {
    ...mascotaVacia(1, 1),
    nombre: 'Luna',
    raza: 'Mestiza',
    sexo: 'hembra',
    peso_actual_kg: '18.5',
    esterilizacion: 'si',
    precision_nacimiento: 'anio',
    anio_nacimiento: new Date().getFullYear() - 4,
    observaciones: 'Datos de ejemplo. Le encantan los paseos tranquilos.',
  };
  const milo = {
    ...mascotaVacia(2, 1),
    nombre: 'Milo',
    especie_id: 2,
    especie: ESPECIES_DEMO[1],
    raza: 'Europeo',
    sexo: 'macho',
    peso_actual_kg: '4.2',
    observaciones: 'Datos de ejemplo. Llevar su manta en las visitas.',
  };
  const version = {
    id: 10,
    numero_version: 1,
    indicaciones:
      'Ejemplo de cuidado: cepillado suave. Adaptar las pautas reales a las instrucciones del veterinario.',
    cantidad: null,
    unidad: null,
    fecha_inicio: dia(-2),
    fecha_fin: dia(14),
    tipo_frecuencia: 'diaria',
    horarios: ['19:00'],
    dias_semana: null,
    intervalo_horas: null,
    ancla_en: null,
    hora_inicio: null,
    vigor_desde_en: hora(-2, '00:00'),
    vigor_hasta_en: null,
    prescriptor: null,
    observaciones: 'Demostración',
    motivo_cambio: null,
  };
  const d: Omit<DatosDemo, 'refugio'> = {
    version: 1,
    siguienteId: 100,
    cuentas: [
      {
        usuario: {
          id: 1,
          nombre: 'Usuario de prueba',
          correo: 'prueba',
          telefono_emergencia: '+12025550129',
        },
        sal: '',
        hash: '',
      },
    ],
    mascotas: [luna, milo],
    colaboradores: [],
    codigos: [],
    auditoria: [],
    resoluciones: [
      {
        id: 11,
        tratamiento_id: 9,
        version_tratamiento_id: 10,
        fecha_hora_programada: dosisAyer,
        registrado_por_id: 1,
        estado: 'administrada',
        fecha_hora_real: dosisAyer,
        cantidad_real: null,
        unidad_real: null,
        realizado_por_nombre: null,
        realizado_por_usuario_id: 1,
        observaciones: 'Dato ficticio',
        motivo_omision: null,
      },
    ],
    historial: [
      {
        id: 3,
        mascota_id: 1,
        clase: 'consultas',
        titulo: 'Revisión anual de ejemplo',
        fecha: dia(-14),
        fecha_consulta: dia(-14),
        motivo: 'Revisión anual de ejemplo',
        observaciones: 'Registro ficticio para explorar la ficha.',
        creado_por_id: 1,
        autor: 'Usuario de prueba',
        puede_editar: true,
      },
      {
        id: 4,
        mascota_id: 1,
        clase: 'vacunas',
        titulo: 'Vacuna de ejemplo',
        nombre: 'Vacuna de ejemplo',
        fecha: dia(-180),
        fecha_administracion: dia(-180),
        proxima_dosis_fecha: dia(5),
        creado_por_id: 1,
        autor: 'Usuario de prueba',
        puede_editar: true,
      },
      {
        id: 5,
        mascota_id: 2,
        clase: 'alergias',
        titulo: 'Sensibilidad de ejemplo',
        alergeno: 'Sensibilidad de ejemplo',
        gravedad: 'leve',
        fecha: dia(-30),
        fecha_deteccion: dia(-30),
        observaciones: 'Registro ficticio.',
        creado_por_id: 1,
        autor: 'Usuario de prueba',
        puede_editar: true,
      },
      {
        id: 11,
        mascota_id: 1,
        clase: 'pesos',
        titulo: '18 kg',
        peso_kg: 18,
        fecha: dia(-90),
        fecha_peso: dia(-90),
        creado_por_id: 1,
        autor: 'Usuario de prueba',
        puede_editar: true,
      },
      {
        id: 12,
        mascota_id: 1,
        clase: 'pesos',
        titulo: '18.5 kg',
        peso_kg: 18.5,
        fecha: dia(-15),
        fecha_peso: dia(-15),
        creado_por_id: 1,
        autor: 'Usuario de prueba',
        puede_editar: true,
      },
      {
        id: 13,
        mascota_id: 2,
        clase: 'pesos',
        titulo: '4.2 kg',
        peso_kg: 4.2,
        fecha: dia(-30),
        fecha_peso: dia(-30),
        creado_por_id: 1,
        autor: 'Usuario de prueba',
        puede_editar: true,
      },
    ],
    tratamientos: [
      {
        id: 9,
        mascota_id: 1,
        nombre: 'Cepillado de Luna',
        tipo: 'cuidado',
        estado: 'en_curso',
        creado_por_id: 1,
        version_actual: version,
        versiones: [version],
      },
    ],
    agenda: [
      {
        id: 6,
        mascota_id: 1,
        tipo: 'tareas',
        titulo: 'Paseo de la tarde',
        estado: 'pendiente',
        fecha_hora_programada: hora(0, '18:00'),
        descripcion: 'Paseo tranquilo y agua al volver.',
        responsable_id: 1,
      },
      {
        id: 7,
        mascota_id: 2,
        tipo: 'citas',
        titulo: 'Revisión de Milo',
        estado: 'programada',
        fecha_hora_inicio: hora(2, '10:30'),
        lugar: 'Clínica de ejemplo',
        descripcion: 'Cita ficticia para probar la agenda.',
      },
      {
        id: 8,
        mascota_id: 1,
        tipo: 'tareas',
        titulo: 'Revisión de su cama',
        estado: 'completada',
        fecha_hora_programada: hora(-4, '12:00'),
      },
    ],
  };
  const preparado = prepararRefugio(d);
  separarRefugioDemo(preparado);
  return preparado;
}
