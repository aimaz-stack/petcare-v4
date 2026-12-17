import { ServicioDemoLocal } from './servicio-demo-local';
import {
  Dosis,
  Evento,
  fechaLocal,
  MascotaApi,
  RegistroSanitario,
  Usuario,
} from '../../shared/models/api';
import { DatosEstadisticas, sumarDias } from '../../shared/models/estadisticas';
import {
  AnimalRefugio,
  DocumentoSalida,
  presenteEn,
  VistaRefugio,
} from '../../shared/models/refugio';
import { cuidadorRefugioDemoId, DatosDemo, refugioDemoId } from './demo-local-datos';

describe('Flujos locales de PetCare V2', () => {
  let demo: ServicioDemoLocal;
  const hoy = fechaLocal();
  const entrar = (correo = 'prueba') =>
    demo.enviar('POST', 'inicio-sesion', { correo, contrasena: 'Birtlh123.' });
  const consulta = (motivo: string) => ({ motivo, fecha_consulta: hoy });
  const movimiento = (tipo: string) => ({
    tipo,
    fecha: hoy,
    procedencia_destino: 'Centro ficticio',
    motivo: 'Ejemplo',
  });
  const clave = 'Ejemplo12345';
  const registrarRefugio = (correo: string, datos: object) =>
    demo.enviar<{ usuario: Usuario }>('POST', 'registro', {
      nombre: 'Nueva cuenta',
      correo,
      contrasena: clave,
      contrasena_confirmation: clave,
      espacio: 'refugio',
      ...datos,
    });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    demo = new ServicioDemoLocal();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('aplica las casillas invitadas, permite cambiarlas y retira el acceso completo', async () => {
    await entrar();
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permiso: 'ayudante',
      permisos: ['historial', 'no_valido'],
      contrasena_actual: 'Birtlh123.',
    });
    await entrar('cuidador');
    expect(await demo.enviar('POST', 'compartir/consultar', { codigo })).toMatchObject({
      permisos: ['historial'],
    });
    await demo.enviar('POST', 'compartir/aceptar', { codigo });
    await demo.enviar('POST', 'mascotas/1/historial/consultas', consulta('Primera consulta'));
    await expect(
      demo.enviar('PATCH', 'mascotas/1', { nombre: 'Otro nombre' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      demo.enviar('PATCH', 'mascotas/1/colaboradores/2', { permisos: ['ficha'] }),
    ).rejects.toMatchObject({ status: 403 });
    await entrar();
    const hora = new Date(`${hoy}T12:00`).toISOString();
    await demo.enviar('PATCH', 'mascotas/1/colaboradores/2', { permisos: ['agenda'] });
    const tarea = await demo.enviar<{ id: number }>('POST', 'mascotas/1/agenda/tareas', {
      titulo: 'Tarea demo',
      fecha_hora_programada: hora,
      responsable_id: 2,
    });
    await entrar('cuidador');
    await expect(
      demo.enviar('PATCH', 'mascotas/1', { nombre: 'Luna revisada' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      demo.enviar('POST', 'mascotas/1/agenda/tareas', {
        titulo: 'No autorizada',
        fecha_hora_programada: hora,
      }),
    ).rejects.toMatchObject({ status: 403 });
    const resolver = `mascotas/1/agenda/tareas/${tarea.id}/resolver`;
    expect(await demo.enviar('POST', resolver, { estado: 'completada' })).toMatchObject({
      estado: 'pendiente_confirmacion',
      realizado_por_ayudante_id: 2,
    });
    await expect(demo.enviar('POST', resolver, { estado: 'completada' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      demo.enviar('POST', 'mascotas/1/historial/consultas', consulta('No autorizada')),
    ).rejects.toMatchObject({ status: 403 });
    await expect(demo.enviar('DELETE', 'mascotas/1')).rejects.toMatchObject({ status: 403 });
    await entrar();
    expect(await demo.enviar('POST', resolver, { estado: 'pendiente' })).toMatchObject({
      estado: 'pendiente',
    });
    expect(await demo.enviar('POST', resolver, { estado: 'completada' })).toMatchObject({
      estado: 'completada',
      completado_por_id: 1,
    });
    await demo.enviar('DELETE', 'mascotas/1/colaboradores/2');
    await entrar('cuidador');
    await expect(demo.get('mascotas/1')).rejects.toMatchObject({ status: 404 });
  });

  it('mantiene separado el refugio, aplica asignaciones y no deja que el cuidador se autopromueva', async () => {
    await entrar();
    const mascotas = await demo.get<MascotaApi[]>('mascotas');
    await expect(demo.get('refugio')).rejects.toMatchObject({ status: 403 });
    await expect(demo.enviar('POST', 'refugio/animales', {})).rejects.toMatchObject({
      status: 403,
    });
    await entrar('refugio');
    const { animales } = await demo.get<VistaRefugio>('refugio');
    expect(animales.length).toBeGreaterThan(12);
    await expect(demo.get('mascotas')).rejects.toMatchObject({ status: 403 });
    await expect(demo.enviar('POST', 'mascotas', {})).rejects.toMatchObject({ status: 403 });
    expect(mascotas.map((m) => m.nombre)).toEqual(
      expect.arrayContaining(['Luna', 'Milo', 'Ámbar']),
    );
    expect(animales.every((a) => !mascotas.some((m) => m.id === a.mascota.id))).toBe(true);
    const [brisa, , coco] = animales.map((a) => `refugio/animales/${a.mascota.id}`);
    await entrar('cuidador-refugio');
    expect((await demo.get<VistaRefugio>('refugio')).animales.map((a) => a.mascota.nombre)).toEqual(
      ['Brisa', 'Nala'],
    );
    await demo.enviar('POST', `${brisa}/historial/consultas`, consulta('Control de prueba'));
    await expect(
      demo.enviar('POST', `${brisa}/movimientos`, movimiento('salida')),
    ).rejects.toMatchObject({ status: 403 });
    await expect(demo.get(`${coco}/historial`)).rejects.toMatchObject({ status: 404 });
    const cuidador = `refugio/cuidadores/${cuidadorRefugioDemoId}`;
    await expect(demo.enviar('PATCH', cuidador, { todos: true })).rejects.toMatchObject({
      status: 403,
    });
    await entrar('refugio');
    await demo.enviar('PATCH', cuidador, { todos: true, permisos: [] });
    await entrar('cuidador-refugio');
    expect((await demo.get<VistaRefugio>('refugio')).animales).toHaveLength(animales.length);
    await expect(
      demo.enviar('POST', `${brisa}/historial/consultas`, consulta('Otra consulta')),
    ).rejects.toMatchObject({ status: 403 });
    await entrar('refugio');
    await demo.enviar('DELETE', cuidador);
    await entrar('cuidador-refugio');
    expect((await demo.get<VistaRefugio>('refugio')).animales).toEqual([]);
  });

  it('migra la demo anterior sin perder fichas ni las asignaciones del cuidador', async () => {
    await entrar();
    const anterior = JSON.parse(localStorage.getItem('petcare.demo.v1')!) as DatosDemo;
    delete anterior.refugio.centros;
    anterior.cuentas = anterior.cuentas.filter(
      (c) => c.usuario.id !== refugioDemoId && c.usuario.id !== cuidadorRefugioDemoId,
    );
    for (const a of anterior.refugio.animales) {
      a.mascota.propietario_id = 1;
      delete a.centro_id;
    }
    for (const c of anterior.refugio.cuidadores) {
      c.usuario_id = 2;
      delete c.centro_id;
    }
    anterior.mascotas.find((m) => m.id === 1)!.nombre = 'Luna actualizada';
    const brisa = anterior.refugio.animales.find((a) => a.mascota.nombre === 'Brisa')!;
    brisa.mascota.observaciones = 'Ficha existente';
    localStorage.setItem('petcare.demo.v1', JSON.stringify(anterior));

    await entrar('cuidador-refugio');
    expect(await demo.get('refugio')).toMatchObject({
      permisos: ['consultas', 'dosis'],
      animales: [
        expect.objectContaining({
          mascota: expect.objectContaining({
            id: brisa.mascota.id,
            observaciones: 'Ficha existente',
          }),
        }),
        expect.objectContaining({ mascota: expect.objectContaining({ nombre: 'Nala' }) }),
      ],
    });
    await entrar();
    expect(await demo.get('mascotas/1')).toMatchObject({ nombre: 'Luna actualizada' });
    await expect(demo.get('refugio')).rejects.toMatchObject({ status: 403 });
  });

  it('desasigna tareas al revocar a un ayudante sin perder la autoría de una revisión', async () => {
    await entrar();
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permiso: 'ayudante',
      permisos: ['agenda'],
      contrasena_actual: 'Birtlh123.',
    });
    await entrar('cuidador');
    await demo.enviar('POST', 'compartir/aceptar', { codigo });
    await entrar();
    const ruta = 'mascotas/1/agenda/tareas';
    const datos = {
      fecha_hora_programada: new Date(`${hoy}T12:00`).toISOString(),
      responsable_id: 2,
    };
    const abierta = await demo.enviar<{ id: number }>('POST', ruta, {
      ...datos,
      titulo: 'Tarea pendiente',
    });
    const enviada = await demo.enviar<{ id: number }>('POST', ruta, {
      ...datos,
      titulo: 'Tarea a revisar',
    });
    await entrar('cuidador');
    await demo.enviar('POST', `${ruta}/${enviada.id}/resolver`, { estado: 'completada' });
    await entrar();
    await demo.enviar('DELETE', 'mascotas/1/colaboradores/2');
    expect(await demo.get(ruta)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: abierta.id, estado: 'pendiente', responsable_id: null }),
        expect.objectContaining({
          id: enviada.id,
          estado: 'pendiente_confirmacion',
          responsable_id: null,
          realizado_por_ayudante_id: 2,
        }),
      ]),
    );
  });

  it('archiva la adopción y conserva el documento de salida solo en el refugio', async () => {
    await entrar('refugio');
    const a = await demo.enviar<AnimalRefugio>('POST', 'refugio/animales', {
      ...movimiento('entrada'),
      nombre: 'Roble',
      especie_id: 1,
    });
    const ruta = `refugio/animales/${a.mascota.id}`;
    await demo.enviar('PATCH', ruta, { clinica_habitual: 'Clínica del ejemplo' });
    await demo.enviar('POST', `${ruta}/historial/consultas`, consulta('Consulta de entrada'));
    await demo.enviar('POST', `${ruta}/tratamientos`, {
      nombre: 'Cuidado de prueba',
      tipo: 'cuidado',
      indicaciones: 'Ejemplo',
      fecha_inicio: hoy,
      tipo_frecuencia: 'diaria',
      horarios: ['09:00'],
    });
    const salida = await demo.enviar<AnimalRefugio>('POST', `${ruta}/movimientos`, {
      ...movimiento('salida'),
      adopcion: true,
    });
    const documento = `${ruta}/salidas/${salida.movimientos.at(-1)!.id}`;
    await demo.enviar('PATCH', ruta, { nombre: 'Nombre actualizado' });
    expect(await demo.get<DocumentoSalida>(documento)).toMatchObject({
      mascota: { nombre: 'Roble', clinica_habitual: 'Clínica del ejemplo' },
    });
    expect(await demo.get<DocumentoSalida>(documento)).toMatchObject({
      salida: { adopcion: true },
      historial: [expect.objectContaining({ titulo: 'Consulta de entrada' })],
    });
    await expect(
      demo.enviar('POST', `${ruta}/adopcion`, { correo: 'adopta@example.test' }),
    ).rejects.toMatchObject({ status: 422 });
    await entrar('cuidador-refugio');
    await expect(demo.get(documento)).rejects.toMatchObject({ status: 404 });
    await entrar();
    await expect(demo.get(documento)).rejects.toMatchObject({ status: 403 });
    await expect(
      demo.enviar('POST', 'refugio/adopciones/aceptar', { codigo: 'ANTIGUO' }),
    ).rejects.toMatchObject({ status: 403 });
    expect((await demo.get<MascotaApi[]>('mascotas')).some((m) => m.nombre === 'Roble')).toBe(
      false,
    );
    await entrar('refugio');
    expect(await demo.get(`${ruta}/historial`)).toEqual([
      expect.objectContaining({ titulo: 'Consulta de entrada' }),
    ]);
  });

  it('crea refugios independientes y admite cuidadores invitados a un solo centro', async () => {
    await entrar('refugio');
    const {
      animales: [brisa],
    } = await demo.get<VistaRefugio>('refugio');
    const gestora = 'gestora@example.test';
    const cuidadora = 'cuidadora@example.test';
    await expect(registrarRefugio(gestora, {})).rejects.toMatchObject({ status: 422 });
    const { usuario } = await registrarRefugio(gestora, {
      modo_refugio: 'crear',
      nombre_refugio: 'Refugio del Roble',
    });
    expect(usuario.espacio).toBe('refugio');
    expect(await demo.get('refugio')).toMatchObject({
      nombre: 'Refugio del Roble',
      gestor: true,
      animales: [],
    });
    await expect(demo.get(`refugio/animales/${brisa.mascota.id}`)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      demo.enviar('PATCH', `refugio/cuidadores/${cuidadorRefugioDemoId}`, { todos: true }),
    ).rejects.toMatchObject({ status: 404 });
    const a = await demo.enviar<AnimalRefugio>('POST', 'refugio/animales', {
      ...movimiento('entrada'),
      nombre: 'Roble',
      especie_id: 1,
    });
    const ruta = `refugio/animales/${a.mascota.id}`;
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'refugio/invitaciones', {
      correo: cuidadora,
      animal_ids: [a.mascota.id],
      permisos: ['consultas'],
    });
    await expect(
      registrarRefugio('intrusa@example.test', { modo_refugio: 'unirse', codigo_refugio: codigo }),
    ).rejects.toMatchObject({ status: 422 });
    const alta = await registrarRefugio(cuidadora, {
      modo_refugio: 'unirse',
      codigo_refugio: codigo,
    });
    expect(await demo.get('refugio')).toMatchObject({
      nombre: 'Refugio del Roble',
      gestor: false,
      permisos: ['consultas'],
      animales: [
        expect.objectContaining({ mascota: expect.objectContaining({ nombre: 'Roble' }) }),
      ],
    });
    await demo.enviar('POST', `${ruta}/historial/consultas`, consulta('Consulta del equipo'));
    await expect(demo.enviar('PATCH', ruta, { nombre: 'Sin permiso' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(demo.get(`refugio/animales/${brisa.mascota.id}`)).rejects.toMatchObject({
      status: 404,
    });
    expect(demo.exportarDatos()).not.toContain('Brisa');
    await entrar('refugio');
    await expect(demo.get(ruta)).rejects.toMatchObject({ status: 404 });
    await expect(
      demo.enviar('DELETE', `refugio/cuidadores/${alta.usuario.id}`),
    ).rejects.toMatchObject({ status: 404 });
    await demo.enviar('POST', 'inicio-sesion', { correo: gestora, contrasena: clave });
    await demo.enviar('DELETE', `refugio/cuidadores/${alta.usuario.id}`);
    await demo.enviar('POST', 'inicio-sesion', { correo: cuidadora, contrasena: clave });
    await expect(
      demo.enviar('POST', 'refugio/unirse', { codigo_refugio: codigo }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(demo.get(ruta)).rejects.toMatchObject({ status: 404 });
  });

  it('conserva historia y dosis al salir y reingresar sin mezclar animales con mascotas', async () => {
    await entrar('refugio');
    const animal = await demo.enviar<AnimalRefugio>('POST', 'refugio/animales', {
      ...movimiento('entrada'),
      nombre: 'Tilo',
      especie_id: 1,
    });
    const ruta = `refugio/animales/${animal.mascota.id}`;
    await demo.enviar('POST', `${ruta}/historial/consultas`, consulta('Ingreso de Tilo'));
    const t = await demo.enviar<{ id: number }>('POST', `${ruta}/tratamientos`, {
      nombre: 'Cuidado ficticio',
      tipo: 'cuidado',
      indicaciones: 'Ejemplo',
      fecha_inicio: hoy,
      fecha_fin: hoy,
      tipo_frecuencia: 'unica',
      horarios: ['10:00'],
    });
    const dosisRuta = `${ruta}/tratamientos/${t.id}/dosis`;
    const [d] = await demo.get<Dosis[]>(`${dosisRuta}?desde=${hoy}&hasta=${hoy}`);
    await demo.enviar('POST', dosisRuta, {
      estado: 'omitida',
      version_tratamiento_id: d.version_tratamiento_id,
      fecha_hora_programada: d.fecha_hora_programada,
    });
    const archivado = await demo.enviar<AnimalRefugio>(
      'POST',
      `${ruta}/movimientos`,
      movimiento('salida'),
    );
    expect(presenteEn(archivado)).toBe(false);
    expect(
      (
        await demo.get<{ eventos: Evento[] }>(`refugio/agenda?desde=${hoy}&hasta=${hoy}`)
      ).eventos.some((e) => e.mascota_id === animal.mascota.id),
    ).toBe(false);
    await expect(
      demo.enviar('POST', `${ruta}/historial/consultas`, consulta('Durante la salida')),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      demo.enviar('POST', `${ruta}/movimientos`, movimiento('salida')),
    ).rejects.toMatchObject({ status: 422 });
    const activo = await demo.enviar<AnimalRefugio>(
      'POST',
      `${ruta}/movimientos`,
      movimiento('entrada'),
    );
    expect(activo.movimientos.map((m) => m.tipo)).toEqual(['entrada', 'salida', 'entrada']);
    expect((await demo.get<RegistroSanitario[]>(`${ruta}/historial`)).map((r) => r.titulo)).toEqual(
      ['Ingreso de Tilo'],
    );
    expect((await demo.get<Dosis[]>(`${dosisRuta}?desde=${hoy}&hasta=${hoy}`))[0].estado).toBe(
      'omitida',
    );
    await expect(demo.get(`mascotas/${animal.mascota.id}`)).rejects.toMatchObject({ status: 403 });
  });

  it('calcula el activo histórico por fecha y no agrega animales del refugio a las estadísticas personales', async () => {
    await entrar('refugio');
    const { animales } = await demo.get<VistaRefugio>('refugio');
    const trasladado = animales.find((a) => !presenteEn(a))!;
    expect(presenteEn(trasladado, trasladado.movimientos[0].fecha)).toBe(true);
    await entrar();
    const datos = await demo.get<DatosEstadisticas>(
      `estadisticas?desde=${sumarDias(hoy, -29)}&hasta=${hoy}`,
    );
    expect(datos.registros.map((r) => r.tipo)).toContain('consulta');
    expect(datos.registros.map((r) => r.tipo)).toContain('dosis');
    const personales = new Set((await demo.get<MascotaApi[]>('mascotas')).map((m) => m.id));
    expect([...datos.cuidados, ...datos.registros].every((e) => personales.has(e.mascota_id))).toBe(
      true,
    );
  });
});
