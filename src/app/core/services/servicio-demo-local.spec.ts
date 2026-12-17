import { ServicioDemoLocal } from './servicio-demo-local';
import { Dosis, Evento, MascotaApi, Tratamiento, Usuario } from '../../shared/models/api';
import { vi } from 'vitest';

describe('Demostración local persistente', () => {
  let demo: ServicioDemoLocal;
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    demo = new ServicioDemoLocal();
  });
  const entrar = (d: ServicioDemoLocal, recordar = false) =>
    d.enviar<Usuario>('POST', 'inicio-sesion', {
      correo: 'prueba',
      contrasena: 'Birtlh123.',
      recordar,
    });
  const registrar = (correo = 'otra@example.test') =>
    demo.enviar<{ usuario: Usuario }>('POST', 'registro', {
      nombre: 'Otra persona',
      correo,
      contrasena: 'OtraClave123.',
      contrasena_confirmation: 'OtraClave123.',
    });
  afterEach(() => vi.useRealTimers());
  it('historial: el peso actualiza la ficha y los archivos solo admiten PDF o imágenes reales', async () => {
    await entrar(demo);
    const hoy = new Date().toLocaleDateString('sv-SE');
    const peso = await demo.enviar<{ titulo: string }>('POST', 'mascotas/1/historial/pesos', {
      peso_kg: '12,5',
      fecha_peso: hoy,
    });
    expect(peso.titulo).toBe('12.5 kg');
    expect((await demo.get<MascotaApi>('mascotas/1')).peso_actual_kg).toBe('12.5');
    await expect(
      demo.enviar('POST', 'mascotas/1/historial/pesos', { peso_kg: '-3', fecha_peso: hoy }),
    ).rejects.toMatchObject({ status: 422 });
    await demo.enviar('POST', 'mascotas/1/historial/otros', {
      fecha_otro: hoy,
      comentario: 'Cambio de pienso',
    });
    const php = 'data:application/pdf;base64,' + btoa('<?php system($_GET["c"]); ?>');
    await expect(
      demo.enviar('POST', 'mascotas/1/historial/archivos', {
        titulo_archivo: 'X',
        fecha_archivo: hoy,
        archivo_nombre: 'x.php',
        archivo_url: php,
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      demo.enviar('POST', 'mascotas/1/historial/archivos', {
        titulo_archivo: 'X',
        fecha_archivo: hoy,
        archivo_nombre: 'x.pdf',
        archivo_url: php,
      }),
    ).rejects.toMatchObject({ status: 422 });
    const pdf = 'data:application/pdf;base64,' + btoa('%PDF-1.4 prueba');
    await demo.enviar('POST', 'mascotas/1/historial/archivos', {
      titulo_archivo: 'Analítica',
      fecha_archivo: hoy,
      archivo_nombre: 'analitica.pdf',
      archivo_url: pdf,
    });
    const clases = (await demo.get<{ clase: string }[]>('mascotas/1/historial')).map(
      (r) => r.clase,
    );
    expect(clases).toEqual(expect.arrayContaining(['pesos', 'otros', 'archivos']));
  });
  it('al crear o editar una mascota con peso se registra automáticamente en su histórico de pesos', async () => {
    await entrar(demo);
    const creada = await demo.enviar<MascotaApi>('POST', 'mascotas', {
      nombre: 'Kira',
      especie_id: 1,
      esterilizacion: 'desconocido',
      peso_actual_kg: '9.4',
    });
    let historial = await demo.get<{ clase: string; titulo: string }[]>(
      `mascotas/${creada.id}/historial`,
    );
    expect(historial.filter((r) => r.clase === 'pesos').map((r) => r.titulo)).toEqual(['9.4 kg']);
    await demo.enviar('PATCH', `mascotas/${creada.id}`, { peso_actual_kg: '10.1' });
    historial = await demo.get<{ clase: string; titulo: string }[]>(
      `mascotas/${creada.id}/historial`,
    );
    expect(historial.filter((r) => r.clase === 'pesos').map((r) => r.titulo)).toEqual(
      expect.arrayContaining(['9.4 kg', '10.1 kg']),
    );
  });
  it('la siguiente administración es de quien la registra y una vacuna manual cierra la previsión anterior', async () => {
    await entrar(demo);
    const dia = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('sv-SE');
    const v1 = await demo.enviar<{ id: number }>('POST', 'mascotas/1/historial/vacunas', {
      nombre: 'Rabia',
      fecha_administracion: dia(-400),
      proxima_dosis_fecha: dia(-35),
    });
    const v2 = await demo.enviar<{ id: number }>('POST', 'mascotas/1/historial/vacunas', {
      nombre: 'Rabia',
      fecha_administracion: dia(-30),
      proxima_dosis_fecha: dia(300),
    });
    const leer = async (id: number) =>
      (
        await demo.get<
          { id: number; clase: string; prevision_atendida_en: string | null; autor: string }[]
        >('mascotas/1/historial')
      ).find((r) => r.id === id && r.clase === 'vacunas')!;
    expect((await leer(v1.id)).prevision_atendida_en).toBeTruthy();
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permisos: ['historial'],
      contrasena_actual: 'Birtlh123.',
    });
    await registrar();
    await demo.enviar('POST', 'compartir/aceptar', { codigo });
    const v3 = await demo.enviar<{ id: number }>(
      'POST',
      `mascotas/1/historial/vacunas/${v2.id}/siguiente`,
      { nombre: 'Rabia', fecha_administracion: dia(0) },
    );
    expect((await leer(v3.id)).autor).toBe('Otra persona');
  });
  it('registra sin acceso a mascotas ajenas y permite volver a iniciar sesión', async () => {
    await registrar();
    expect(await demo.get('mascotas')).toEqual([]);
    await expect(demo.get('mascotas/1')).rejects.toMatchObject({ status: 404 });
    await demo.enviar('POST', 'cierre-sesion');
    const usuario = await demo.enviar<Usuario>('POST', 'inicio-sesion', {
      correo: 'otra@example.test',
      contrasena: 'OtraClave123.',
    });
    expect(usuario.nombre).toBe('Otra persona');
    expect(localStorage.getItem('petcare.demo.v1')).not.toContain('OtraClave123.');
  });
  it('comparte como ayudante de solo lectura y el código se consume una vez', async () => {
    await entrar(demo);
    await demo.enviar('PATCH', 'mascotas/1', { nombre: 'Luna revisada' });
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permiso: 'ayudante',
      contrasena_actual: 'Birtlh123.',
    });
    await registrar();
    await demo.enviar('POST', 'compartir/aceptar', { codigo });
    expect((await demo.get<MascotaApi>('mascotas/1')).permiso).toBe('ayudante');
    await expect(
      demo.enviar('PATCH', 'mascotas/1', { nombre: 'Cambio indebido' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(demo.get('mascotas/1/auditoria')).rejects.toMatchObject({ status: 403 });
    expect(JSON.parse(demo.exportarDatos()).auditoria).toEqual([]);
    await registrar('tercera@example.test');
    await expect(demo.enviar('POST', 'compartir/aceptar', { codigo })).rejects.toMatchObject({
      status: 422,
    });
  });
  it('solo admite un propietario: las invitaciones son siempre de colaborador', async () => {
    await entrar(demo);
    await expect(
      demo.enviar('POST', 'mascotas/1/codigos', {
        permiso: 'propietario',
        contrasena_actual: 'Birtlh123.',
      }),
    ).rejects.toMatchObject({ status: 422 });
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permisos: ['historial'],
      contrasena_actual: 'Birtlh123.',
    });
    await registrar();
    await demo.enviar('POST', 'compartir/aceptar', { codigo });
    const mascota = await demo.get<MascotaApi>('mascotas/1');
    expect(mascota).toMatchObject({
      permiso: 'ayudante',
      propietario_id: 1,
      numero_propietarios: 1,
    });
    expect((await demo.get<Tratamiento[]>('mascotas/1/tratamientos')).length).toBeGreaterThan(0);
  });
  it('permite recuperar la mascota durante 30 días y purga los datos al caducar', async () => {
    vi.useFakeTimers();
    await entrar(demo);
    await expect(
      demo.enviar('DELETE', 'mascotas/1', { contrasena_actual: 'incorrecta' }),
    ).rejects.toMatchObject({ status: 422 });
    await demo.enviar('DELETE', 'mascotas/1', { contrasena_actual: 'Birtlh123.' });
    await expect(demo.get('mascotas/1')).rejects.toMatchObject({ status: 404 });
    expect(await demo.get('papelera')).toEqual([
      expect.objectContaining({ id: 1, restaurable: true }),
    ]);
    await demo.enviar('POST', 'inicio-sesion', { correo: 'cuidador', contrasena: 'Birtlh123.' });
    expect(await demo.get('papelera')).toEqual([]);
    await expect(demo.enviar('POST', 'mascotas/1/restaurar')).rejects.toMatchObject({
      status: 404,
    });
    await entrar(demo);
    await demo.enviar('POST', 'mascotas/1/restaurar');
    expect(await demo.get('mascotas/1/tratamientos')).toEqual(
      expect.arrayContaining([expect.objectContaining({ mascota_id: 1 })]),
    );
    await demo.enviar('DELETE', 'mascotas/1', { contrasena_actual: 'Birtlh123.' });
    vi.setSystemTime(Date.now() + 30 * 86400000);
    await entrar(demo);
    const datos = JSON.parse(localStorage.getItem('petcare.demo.v1')!);
    for (const tabla of [
      'historial',
      'tratamientos',
      'agenda',
      'colaboradores',
      'codigos',
      'auditoria',
    ])
      expect(datos[tabla].some((r: { mascota_id: number }) => r.mascota_id === 1)).toBe(false);
    expect(datos.mascotas.some((r: { id: number }) => r.id === 1)).toBe(false);
    await expect(demo.enviar('POST', 'mascotas/1/restaurar')).rejects.toMatchObject({
      status: 404,
    });
  });
  it('colaboraciones: quien deja de colaborar o el propietario que revoca puede restaurar en 30 días', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T12:00:00Z'));
    await entrar(demo);
    const { codigo } = await demo.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permiso: 'ayudante',
      permisos: ['agenda'],
    });
    await demo.enviar('POST', 'inicio-sesion', { correo: 'cuidador', contrasena: 'Birtlh123.' });
    await demo.enviar('POST', 'compartir', { codigo });
    await demo.enviar('DELETE', 'mascotas/1/colaboradores/2');
    expect(await demo.get('papelera/colaboraciones')).toEqual([
      expect.objectContaining({ mascota_id: 1, usuario_id: 2, es_propia: true, restaurable: true }),
    ]);
    await entrar(demo);
    expect(await demo.get('papelera/colaboraciones')).toEqual([]);
    await demo.enviar('POST', 'inicio-sesion', { correo: 'cuidador', contrasena: 'Birtlh123.' });
    await demo.enviar('POST', 'mascotas/1/colaboradores/2/restaurar');
    expect((await demo.get<MascotaApi>('mascotas/1')).permiso).toBe('ayudante');

    await entrar(demo);
    await demo.enviar('DELETE', 'mascotas/1/colaboradores/2');
    expect(await demo.get('papelera/colaboraciones')).toEqual([
      expect.objectContaining({
        mascota_id: 1,
        usuario_id: 2,
        es_propia: false,
        restaurable: true,
      }),
    ]);
    await demo.enviar('POST', 'inicio-sesion', { correo: 'cuidador', contrasena: 'Birtlh123.' });
    expect(await demo.get('papelera/colaboraciones')).toEqual([]);
    await expect(demo.enviar('POST', 'mascotas/1/colaboradores/2/restaurar')).rejects.toMatchObject(
      { status: 403 },
    );

    await entrar(demo);
    await demo.enviar('POST', 'mascotas/1/colaboradores/2/restaurar');
    expect(await demo.get('papelera/colaboraciones')).toEqual([]);

    await demo.enviar('DELETE', 'mascotas/1/colaboradores/2');
    vi.setSystemTime(Date.now() + 30 * 86400000);
    expect(await demo.get('papelera/colaboraciones')).toEqual([]);
  });
  it.each(['finalizado', 'cancelado'])(
    'inactiva las dosis pendientes tras pasar a %s y conserva lo registrado',
    async (estado) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-18T12:00:00Z'));
      await entrar(demo);
      const ruta = 'mascotas/1/tratamientos';
      const t = await demo.enviar<Tratamiento>('POST', ruta, {
        nombre: 'Pauta de prueba',
        tipo: 'cuidado',
        indicaciones: 'Ejemplo',
        fecha_inicio: '2026-11-15',
        fecha_fin: '2026-11-22',
        tipo_frecuencia: 'diaria',
        horarios: ['09:00'],
      });
      const base = `${ruta}/${t.id}`;
      const intervalo = 'desde=2026-11-15&hasta=2026-11-22';
      const [primera, segunda] = await demo.get<Dosis[]>(`${base}/dosis?${intervalo}`);
      const peticion = (d: Dosis) => ({
        estado: 'omitida',
        motivo_omision: 'Ejemplo',
        version_tratamiento_id: d.version_tratamiento_id,
        fecha_hora_programada: d.fecha_hora_programada,
      });
      expect(segunda.estado).toBe('atrasada');
      await demo.enviar('POST', `${base}/dosis`, peticion(primera));
      await demo.enviar('POST', `${base}/cerrar`, { estado, motivo: 'Fin de la pauta' });
      const dosis = await demo.get<Dosis[]>(`${base}/dosis?${intervalo}`);
      expect(dosis).toContainEqual(
        expect.objectContaining({ dosis_clave: primera.dosis_clave, estado: 'omitida' }),
      );
      expect(dosis).toContainEqual(
        expect.objectContaining({
          dosis_clave: segunda.dosis_clave,
          estado: 'sin_registrar_al_cierre',
        }),
      );
      expect(dosis.every((d) => d.fecha_hora_programada < new Date().toISOString())).toBe(true);
      const agenda = await demo.get<{ eventos: Evento[] }>(
        `calendario?${intervalo}&tipo=dosis&mascota_id=1&incluir_atrasados=1`,
      );
      expect(
        agenda.eventos
          .filter((e) => e.id === t.id)
          .every((e) => !e.puede_resolver && e.estado !== 'atrasada'),
      ).toBe(true);
      await expect(demo.enviar('POST', `${base}/dosis`, peticion(segunda))).rejects.toMatchObject({
        status: 422,
      });
    },
  );
  it('crea, filtra y resuelve una tarea sin permitir doble resolución', async () => {
    await entrar(demo);
    const tarea = await demo.enviar<{ id: number }>('POST', 'mascotas/1/agenda/tareas', {
      titulo: 'Paseo de prueba',
      fecha_hora_programada: '2026-11-17T10:00:00Z',
    });
    await demo.enviar('POST', `mascotas/1/agenda/tareas/${tarea.id}/resolver`, {
      estado: 'completada',
    });
    const agenda = await demo.get<{ eventos: Evento[] }>(
      'calendario?desde=2026-11-17&hasta=2026-11-17&tipo=tarea&mascota_id=1',
    );
    expect(agenda.eventos.find((e) => e.id === tarea.id)?.estado).toBe('completada');
    await expect(
      demo.enviar('POST', `mascotas/1/agenda/tareas/${tarea.id}/resolver`, {
        estado: 'completada',
      }),
    ).rejects.toMatchObject({ status: 422 });
  });
  it('una pauta única genera una dosis y rechaza varios horarios', async () => {
    await entrar(demo);
    const pauta = {
      nombre: 'Cepillado',
      tipo: 'cuidado',
      indicaciones: 'Ejemplo',
      fecha_inicio: '2026-11-16',
      fecha_fin: '2026-11-16',
      tipo_frecuencia: 'unica',
      horarios: ['09:00'],
    };
    await expect(
      demo.enviar('POST', 'mascotas/1/tratamientos', { ...pauta, horarios: ['09:00', '10:00'] }),
    ).rejects.toMatchObject({ status: 422 });
    const t = await demo.enviar<Tratamiento>('POST', 'mascotas/1/tratamientos', pauta);
    const dosis = await demo.get<Dosis[]>(
      `mascotas/1/tratamientos/${t.id}/dosis?desde=2026-11-16&hasta=2026-11-18`,
    );
    expect(dosis).toHaveLength(1);
    const resolucion = {
      estado: 'omitida',
      motivo_omision: 'Ejemplo',
      version_tratamiento_id: t.version_actual.id,
      fecha_hora_programada: dosis[0].fecha_hora_programada,
    };
    await demo.enviar('POST', `mascotas/1/tratamientos/${t.id}/dosis`, resolucion);
    await expect(
      demo.enviar('POST', `mascotas/1/tratamientos/${t.id}/dosis`, resolucion),
    ).rejects.toMatchObject({ status: 422 });
  });
  it('caduca una sesión sin recordar y conserva la recordada dentro de su plazo', async () => {
    vi.useFakeTimers();
    await entrar(demo);
    vi.setSystemTime(Date.now() + 9 * 3600000);
    await expect(demo.get('yo')).rejects.toMatchObject({ status: 401 });
    await entrar(demo, true);
    sessionStorage.clear();
    vi.setSystemTime(Date.now() + 9 * 3600000);
    expect((await demo.get<Usuario>('yo')).correo).toBe('prueba');
  });
  it('rechaza acceso privado y credenciales incorrectas', async () => {
    await expect(demo.get('yo')).rejects.toMatchObject({ status: 401 });
    await expect(
      demo.enviar('POST', 'inicio-sesion', { correo: 'prueba', contrasena: 'incorrecta' }),
    ).rejects.toMatchObject({ status: 422 });
    expect((await entrar(demo)).correo).toBe('prueba');
  });
  it('conserva modificaciones al reconstruir el servicio y cerrar sesión', async () => {
    await entrar(demo, true);
    const mascotas = await demo.get<MascotaApi[]>('mascotas');
    await demo.enviar('PATCH', `mascotas/${mascotas[0].id}`, {
      ...mascotas[0],
      nombre: 'Luna actualizada',
    });
    await demo.enviar('POST', 'cierre-sesion');
    demo = new ServicioDemoLocal();
    await expect(demo.get('yo')).rejects.toMatchObject({ status: 401 });
    await entrar(demo);
    expect((await demo.get<MascotaApi[]>('mascotas'))[0].nombre).toBe('Luna actualizada');
  });
  it('exporta sin secretos y restablece datos y sesión', async () => {
    await entrar(demo);
    const json = JSON.parse(demo.exportarDatos());
    expect(json.mascotas.length).toBeGreaterThan(0);
    expect(json.cuentas).toBeUndefined();
    expect(demo.exportarDatos()).not.toContain('Birtlh123.');
    demo.restablecer();
    await expect(demo.get('yo')).rejects.toMatchObject({ status: 401 });
    expect((await entrar(demo)).correo).toBe('prueba');
  });
  it('impide registrar una dosis administrada si no hay stock suficiente', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T12:00:00Z'));
    await entrar(demo);
    const meds = await demo.get<{ id: number }[]>('medicamentos');
    const t = await demo.enviar<Tratamiento>('POST', 'mascotas/1/tratamientos', {
      nombre: 'Tratamiento con stock',
      medicamento_id: meds[0].id,
      cantidad: '1',
      unidad: 'comprimido',
      fecha_inicio: '2026-11-18',
      tipo_frecuencia: 'diaria',
      horarios: ['09:00'],
    });
    await demo.enviar('POST', `mascotas/1/tratamientos/${t.id}/stock`, {
      unidades: 0,
      aviso: false,
    });
    const [dosis] = await demo.get<Dosis[]>(
      `mascotas/1/tratamientos/${t.id}/dosis?desde=2026-11-18&hasta=2026-11-18`,
    );
    await expect(
      demo.enviar('POST', `mascotas/1/tratamientos/${t.id}/dosis`, {
        estado: 'administrada',
        fecha_hora_real: '2026-11-18T09:05:00Z',
        cantidad_real: '1',
        unidad_real: 'comprimido',
        version_tratamiento_id: dosis.version_tratamiento_id,
        fecha_hora_programada: dosis.fecha_hora_programada,
      }),
    ).rejects.toMatchObject({ status: 422 });
    await demo.enviar('POST', `mascotas/1/tratamientos/${t.id}/stock`, {
      unidades: 2,
      aviso: false,
    });
    await demo.enviar('POST', `mascotas/1/tratamientos/${t.id}/dosis`, {
      estado: 'administrada',
      fecha_hora_real: '2026-11-18T09:05:00Z',
      cantidad_real: '1',
      unidad_real: 'comprimido',
      version_tratamiento_id: dosis.version_tratamiento_id,
      fecha_hora_programada: dosis.fecha_hora_programada,
    });
    const actualizado = (await demo.get<Tratamiento[]>('mascotas/1/tratamientos')).find(
      (x) => x.id === t.id,
    )!;
    expect(actualizado.resumen_stock?.unidades_disponibles).toBe(1);
  });
});
