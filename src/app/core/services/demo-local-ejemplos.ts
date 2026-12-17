import {
  MascotaApi,
  RegistroSanitario,
  Tratamiento,
  VersionTratamiento,
  fechaLocal,
} from '../../shared/models/api';
import { MovimientoRefugio, estadosRefugio } from '../../shared/models/refugio';
import { DatosDemo, catalogosDemo, mascotaVacia, refugioDemoId } from './demo-local-datos';

const dia = (desplazamiento: number) => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + desplazamiento);
  return fechaLocal(fecha);
};
const hora = (n: number, h: string) => {
  const desplazamiento = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Madrid',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(new Date(`${dia(n)}T12:00Z`))
    .find((p) => p.type === 'timeZoneName')?.value;
  return new Date(
    Date.parse(`${dia(n)}T${h}:00Z`) - Number(desplazamiento?.slice(3) || 0) * 3600000,
  ).toISOString();
};

/** Solo agrega muestras nuevas. No modifica fichas, permisos ni teléfonos existentes. */
export function ampliarEjemplos(d: DatosDemo): boolean {
  if (d.ejemplos_ampliados) return false;
  const catalogos = catalogosDemo(d);
  const gestor = d.cuentas.find((c) => c.usuario.id === 1)?.usuario;
  if (!gestor) return false;
  const cuidador = d.cuentas.find((c) => c.usuario.id === 2)?.usuario;
  const id = () => d.siguienteId++;
  const nombreGestor = gestor.nombre;
  const medicinas = ['Producto ficticio A', 'Producto ficticio B'].map((nombre, i) => {
    const formato = i === 0 ? 'comprimidos' : 'ml';
    const existente = catalogos.medicamentos.find(
      (m) => m.nombre === nombre && m.formato === formato,
    );
    if (existente) return existente;
    const med = {
      id: id(),
      nombre,
      principio_activo: null,
      formato,
      unidades_por_envase: i === 0 ? 14 : 50,
    };
    catalogos.medicamentos.push(med);
    return med;
  });
  function mascota(
    nombre: string,
    especie: number,
    raza?: string,
    datos: Partial<MascotaApi> = {},
  ): MascotaApi {
    return {
      ...mascotaVacia(id(), gestor!.id),
      nombre,
      especie_id: especie,
      especie: catalogos.especies.find((e) => e.id === especie)!,
      raza: raza ?? null,
      raza_id:
        catalogos.razas.find((r) => r.especie_id === especie && r.nombre === raza)?.id ?? null,
      ...datos,
    };
  }
  function historial(
    m: MascotaApi,
    clase: string,
    titulo: string,
    n: number,
    datos: Partial<RegistroSanitario> = {},
  ) {
    const fecha = dia(n);
    d.historial.push({
      id: id(),
      mascota_id: m.id,
      clase,
      titulo,
      fecha,
      autor: nombreGestor,
      creado_por_id: m.propietario_id,
      puede_editar: true,
      ...datos,
    });
  }
  function consulta(m: MascotaApi, n: number, titulo: string, diagnostico: string) {
    historial(m, 'consultas', titulo, n, {
      fecha_consulta: dia(n),
      motivo: titulo,
      observaciones: diagnostico,
      clinica_veterinario: 'Clínica veterinaria de ejemplo',
    });
  }
  function cita(m: MascotaApi, n: number, titulo: string, estado = 'programada') {
    d.agenda.push({
      id: id(),
      mascota_id: m.id,
      tipo: 'citas',
      titulo,
      estado,
      fecha_hora_inicio: hora(n, '12:00'),
      lugar: 'Clínica veterinaria de ejemplo',
    });
  }
  function tratamiento(
    m: MascotaApi,
    nombre: string,
    n: number,
    fin: number | null,
    indiceMed?: number,
    horas = ['09:00'],
  ): Tratamiento {
    const med = indiceMed === undefined ? null : medicinas[indiceMed];
    const pauta: VersionTratamiento = {
      id: id(),
      numero_version: 1,
      indicaciones: 'Pauta ficticia para probar el seguimiento. No es una indicación veterinaria.',
      cantidad: med ? (indiceMed === 0 ? '1' : '2.5') : null,
      unidad: med?.formato ?? null,
      fecha_inicio: dia(n),
      fecha_fin: fin === null ? null : dia(fin),
      tipo_frecuencia: 'diaria',
      horarios: horas,
      dias_semana: null,
      intervalo_horas: null,
      ancla_en: null,
      hora_inicio: null,
      vigor_desde_en: hora(n, '00:00'),
      vigor_hasta_en: null,
      prescriptor: 'Equipo veterinario de ejemplo',
      observaciones: null,
      motivo_cambio: null,
    };
    const t: Tratamiento = {
      id: id(),
      mascota_id: m.id,
      nombre,
      tipo: med ? 'medicamento' : 'cuidado',
      estado: 'en_curso',
      creado_por_id: m.propietario_id,
      version_actual: pauta,
      versiones: [pauta],
      medicamento_id: med?.id ?? null,
    };
    d.tratamientos.push(t);
    return t;
  }
  function toma(t: Tratamiento, n: number, estado: 'administrada' | 'omitida', h?: string) {
    const v = t.version_actual,
      programada = hora(n, h ?? v.horarios![0]);
    const r = {
      id: id(),
      tratamiento_id: t.id,
      version_tratamiento_id: v.id,
      fecha_hora_programada: programada,
      registrado_por_id: t.creado_por_id,
      estado,
      fecha_hora_real: estado === 'administrada' ? programada : null,
      cantidad_real: estado === 'administrada' ? v.cantidad : null,
      unidad_real: estado === 'administrada' ? v.unidad : null,
      realizado_por_nombre: null,
      realizado_por_usuario_id: estado === 'administrada' ? t.creado_por_id : null,
      observaciones: 'Registro ficticio',
      motivo_omision: estado === 'omitida' ? 'Omisión de ejemplo' : null,
    };
    d.resoluciones.push(r);
    if (t.stock && estado === 'administrada')
      t.stock.movimientos.push({
        id: id(),
        cantidad: -Number(v.cantidad),
        fecha: programada,
        motivo: 'Dosis administrada',
        autor: nombreGestor,
        resolucion_id: r.id,
      });
  }
  const ambar = mascota('Ámbar', 1, 'Labrador retriever', {
    sexo: 'hembra',
    esterilizacion: 'si',
    peso_actual_kg: '24.2',
    microchip: 'DEMO-000042',
    foto_url: 'demo-ambar.svg',
    precision_nacimiento: 'exacta',
    anio_nacimiento: new Date().getFullYear() - 6,
    mes_nacimiento: 4,
    dia_nacimiento: 12,
    condiciones_cronicas: 'Artrosis en seguimiento (ejemplo ficticio).',
    clinica_habitual: 'Clínica veterinaria de ejemplo',
    telefono_clinica: '+12025550146',
  });
  const nori = mascota('Nori', 2, 'Siamés', {
    sexo: 'macho',
    peso_actual_kg: '4.6',
    precision_nacimiento: 'mes_anio',
    anio_nacimiento: new Date().getFullYear() - 3,
    mes_nacimiento: 8,
  });
  const pelusa = mascota('Pelusa', 3, 'Belier', {
    peso_actual_kg: '1.85',
    observaciones: 'Revisión regular de peso y alimentación.',
  });
  const kiko = mascota('Kiko', 4, 'Ninfa', {
    peso_actual_kg: '0.091',
    observaciones: 'Seguimiento de muda y enriquecimiento.',
  });
  const tango = mascota('Tango', 1, 'Galgo español', {
    peso_actual_kg: '27',
    esterilizacion: 'si',
  });
  const bruno = mascota('Bruno', 1, 'Podenco', { peso_actual_kg: '14.3' });
  const nieve = mascota('Nieve', 2, 'Europeo', { peso_actual_kg: '3.8' });
  d.mascotas.push(ambar, nori, pelusa, kiko, tango, bruno, nieve);
  if (cuidador) {
    const base = {
      usuario_id: cuidador.id,
      nombre: cuidador.nombre,
      permiso: 'ayudante' as const,
      invitado_por_id: gestor.id,
      creado_en: hora(-12, '12:00'),
    };
    d.colaboradores.push(
      { ...base, mascota_id: ambar.id, permisos: ['agenda', 'dosis'] },
      { ...base, mascota_id: nori.id, permisos: ['agenda'] },
    );
    d.agenda.push({
      id: id(),
      mascota_id: ambar.id,
      tipo: 'tareas',
      titulo: 'Paseo y revisión de movilidad',
      estado: 'pendiente_confirmacion',
      fecha_hora_programada: hora(-1, '18:00'),
      responsable_id: cuidador.id,
      realizado_por_ayudante_id: cuidador.id,
      realizado_en: hora(-1, '18:20'),
    });
    d.agenda.push({
      id: id(),
      mascota_id: nori.id,
      tipo: 'tareas',
      titulo: 'Limpiar el comedero',
      estado: 'pendiente',
      fecha_hora_programada: hora(0, '18:00'),
      responsable_id: cuidador.id,
    });
  }
  historial(ambar, 'alergias', 'Alergia alimentaria de ejemplo', -68, {
    alergeno: 'Alérgeno ficticio A',
    gravedad: 'grave',
    sintomas: 'Ejemplo de reacción que debe revisarse en consulta.',
    fecha_deteccion: dia(-68),
  });
  historial(ambar, 'vacunas', 'Vacunación anual registrada', -90, {
    nombre: 'Vacunación anual registrada',
    fecha_administracion: dia(-90),
    proxima_dosis_fecha: dia(15),
  });
  historial(ambar, 'desparasitaciones', 'Desparasitación de seguimiento', -38, {
    producto: 'Producto de ejemplo',
    tipo: 'interna',
    fecha_aplicacion: dia(-38),
    proxima_aplicacion_fecha: dia(4),
  });
  historial(nori, 'vacunas', 'Revisión de calendario vacunal', -80, {
    nombre: 'Revisión de calendario vacunal',
    fecha_administracion: dia(-80),
    proxima_dosis_fecha: dia(8),
  });
  for (const [m, kg, dias] of [
    [ambar, 23.6, -90],
    [ambar, 24.2, -16],
    [nori, 4.4, -80],
    [nori, 4.6, -7],
    [pelusa, 1.85, -11],
    [kiko, 0.091, -14],
    [tango, 27, -24],
    [bruno, 14.3, -20],
    [nieve, 3.8, -18],
  ] as const) {
    historial(m, 'pesos', `${kg} kg`, dias, {
      peso_kg: kg,
      fecha_peso: dia(dias),
    });
  }
  consulta(ambar, -16, 'Revisión de movilidad', 'Seguimiento del estado articular.');
  consulta(nori, -7, 'Revisión digestiva de seguimiento', 'Control programado; registro ficticio.');
  consulta(pelusa, -11, 'Revisión dental', 'Seguimiento de la alimentación.');
  consulta(tango, -24, 'Revisión tras adopción', 'Primera visita de control.');
  cita(ambar, 6, 'Control veterinario de movilidad');
  cita(nori, -7, 'Control digestivo', 'realizada');
  cita(kiko, 11, 'Revisión de plumas');
  cita(bruno, 18, 'Primera revisión');
  for (const [m, n, titulo] of [
    [ambar, -5, 'Comprobar el bebedero'],
    [pelusa, -9, 'Anotar el peso semanal'],
    [kiko, 3, 'Cambiar el material de enriquecimiento'],
    [tango, 2, 'Paseo corto'],
    [nieve, 4, 'Revisar el transportín'],
  ] as const) {
    d.agenda.push({
      id: id(),
      mascota_id: m.id,
      tipo: 'tareas',
      titulo,
      estado: n < 0 ? 'completada' : 'pendiente',
      fecha_hora_programada: hora(n, '18:00'),
      responsable_id: gestor.id,
    });
  }
  const t = tratamiento(ambar, 'Seguimiento de movilidad', -12, null, 0, ['09:00', '19:00']);
  t.stock = {
    dias_antelacion_aviso: 5,
    movimientos: [
      {
        id: id(),
        cantidad: 9,
        fecha: hora(-8, '12:00'),
        motivo: 'Stock inicial',
        autor: nombreGestor,
      },
    ],
  };
  toma(t, -6, 'administrada');
  toma(t, -4, 'omitida');
  toma(t, -3, 'administrada', '19:00');
  toma(t, -1, 'administrada', '19:00');
  const tn = tratamiento(nori, 'Pauta digestiva ficticia', -9, 15, 1);
  tn.stock = {
    dias_antelacion_aviso: 3,
    movimientos: [
      {
        id: id(),
        cantidad: 20,
        fecha: hora(-9, '08:00'),
        motivo: 'Stock inicial',
        autor: nombreGestor,
      },
      {
        id: id(),
        cantidad: 50,
        fecha: hora(-4, '12:00'),
        motivo: 'Reposición',
        autor: nombreGestor,
      },
    ],
  };
  toma(tn, -8, 'administrada');
  toma(tn, -5, 'omitida');
  toma(tn, -2, 'administrada');
  toma(tratamiento(pelusa, 'Seguimiento del peso', -19, 9), -8, 'administrada');
  tratamiento(tango, 'Cuidado de adaptación', -12, 9);

  const movimiento = (
    tipo: 'entrada' | 'salida',
    n: number,
    motivo: string,
  ): MovimientoRefugio => ({
    id: id(),
    tipo,
    fecha: dia(n),
    motivo,
    autor: nombreGestor,
    procedencia_destino: 'Red de acogida ficticia',
  });
  [
    'Faro',
    'Arce',
    'Bambú',
    'Lía',
    'Senda',
    'Chispa',
    'Castaño',
    'Copito',
    'Bruno II',
    'Junco',
    'Miel',
    'Bola',
  ].forEach((nombre, i) => {
    const m = mascota(nombre, 1 + (i % 4), undefined, { propietario_id: refugioDemoId });
    const edadEntrada = -43 + i * 3;
    const movimientos = [movimiento('entrada', edadEntrada, 'Entrada para seguimiento')];
    if (i % 3 === 0) movimientos.push(movimiento('salida', edadEntrada + 7, 'Salida a acogida'));
    if (i % 6 === 0)
      movimientos.push(movimiento('entrada', edadEntrada + 13, 'Reingreso tras acogida'));
    const activo = movimientos.at(-1)?.tipo === 'entrada';
    d.refugio.animales.push({
      mascota: m,
      centro_id: refugioDemoId,
      estado: estadosRefugio[(i + 1) % estadosRefugio.length].clave,
      movimientos,
    });
    consulta(m, edadEntrada + 2, 'Consulta de ingreso', 'Evaluación ficticia de acogida.');
    if (activo && i % 2 === 0) {
      cita(m, i + 1, 'Consulta de control del centro');
      const cuidado = tratamiento(
        m,
        'Cuidado individual de seguimiento',
        -3,
        5,
        i === 6 ? 1 : undefined,
      );
      if (i === 6)
        cuidado.stock = {
          dias_antelacion_aviso: 4,
          movimientos: [
            {
              id: id(),
              cantidad: 7.5,
              fecha: hora(-3, '08:00'),
              motivo: 'Stock inicial',
              autor: nombreGestor,
            },
          ],
        };
      toma(cuidado, -2, 'administrada');
    }
  });
  d.ejemplos_ampliados = true;
  return true;
}
