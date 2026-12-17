import { ServicioDemoLocal } from './servicio-demo-local';
import { Dosis, Evento, MascotaApi, Tratamiento, fechaLocal } from '../../shared/models/api';
import { sumarDias } from '../../shared/models/estadisticas';
import { Medicamento } from '../../shared/models/catalogos';

describe('Propuesta funcional en la demo V2', () => {
  let api: ServicioDemoLocal;
  const clave = 'Birtlh123.';
  const entrar = (correo = 'prueba') =>
    api.enviar('POST', 'inicio-sesion', { correo, contrasena: clave });
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    api = new ServicioDemoLocal();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('normaliza catálogos y deduce fechas parciales al guardar una ficha', async () => {
    await entrar();
    const especie = await api.enviar<{ id: number }>('POST', 'especies', {
      nombre: '  Caballo   miniatura  ',
    });
    await expect(
      api.enviar('POST', 'especies', { nombre: 'CABALLO miniatura' }),
    ).rejects.toMatchObject({ status: 422 });
    const raza = await api.enviar<{ id: number }>('POST', 'razas', {
      especie_id: especie.id,
      nombre: ' Pony ',
    });
    const misma = await api.enviar('POST', 'razas', { especie_id: 1, nombre: 'Pony' });
    expect(misma).toBeTruthy();
    const d = {
      nombre: 'Neblina',
      especie_id: especie.id,
      raza_id: raza.id,
      anio_nacimiento: 2020,
      mes_nacimiento: 2,
    };
    expect(await api.enviar('POST', 'mascotas', d)).toMatchObject({
      raza: 'Pony',
      precision_nacimiento: 'mes_anio',
    });
    await expect(
      api.enviar('POST', 'mascotas', { ...d, dia_nacimiento: 30 }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(api.enviar('POST', 'mascotas', { ...d, especie_id: 1 })).rejects.toMatchObject({
      status: 422,
    });
  });

  it('mantiene un único propietario: nadie lo degrada ni asciende a otro', async () => {
    await entrar();
    const { codigo } = await api.enviar<{ codigo: string }>('POST', 'mascotas/1/codigos', {
      permisos: ['historial'],
      contrasena_actual: clave,
    });
    await entrar('cuidador');
    await api.enviar('POST', 'compartir/aceptar', { codigo }).catch(() => undefined);
    await expect(
      api.enviar('PATCH', 'mascotas/1/colaboradores/1', {
        permiso: 'ayudante',
        contrasena_actual: clave,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await entrar();
    await expect(
      api.enviar('PATCH', 'mascotas/1/colaboradores/2', {
        permiso: 'propietario',
        contrasena_actual: clave,
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(await api.get('mascotas/1')).toMatchObject({
      propietario_id: 1,
      numero_propietarios: 1,
    });
  });

  it('repone stock y corrige tomas sin doble descuento', async () => {
    await entrar();
    const [med] = await api.get<Medicamento[]>('medicamentos');
    const ayer = sumarDias(fechaLocal(), -1);
    const t = await api.enviar<Tratamiento>('POST', 'mascotas/1/tratamientos', {
      nombre: 'Pauta de prueba',
      tipo: 'medicamento',
      medicamento_id: med.id,
      indicaciones: 'Ejemplo ficticio',
      cantidad: 0.5,
      fecha_inicio: ayer,
      tipo_frecuencia: 'diaria',
      horarios: ['09:00'],
    });
    const ruta = `mascotas/1/tratamientos/${t.id}`;
    const ajustarStock = (unidades: number) =>
      api.enviar<Tratamiento>('POST', `${ruta}/stock`, {
        unidades,
        aviso: true,
        dias_antelacion_aviso: 5,
      });
    const saldo = async () =>
      (await api.get<Tratamiento[]>('mascotas/1/tratamientos')).find((x) => x.id === t.id)!
        .resumen_stock!.unidades_disponibles;
    await ajustarStock(2);
    const [d] = await api.get<Dosis[]>(`${ruta}/dosis?desde=${ayer}&hasta=${ayer}`);
    const base = {
      version_tratamiento_id: d.version_tratamiento_id,
      fecha_hora_programada: d.fecha_hora_programada,
    };
    const administrada = {
      ...base,
      estado: 'administrada',
      fecha_hora_real: d.fecha_hora_programada,
      cantidad_real: 0.5,
      unidad_real: med.formato,
    };
    const r = await api.enviar<{ id: number }>('POST', `${ruta}/dosis`, administrada);
    expect(await saldo()).toBe(1.5);
    await expect(api.enviar('POST', `${ruta}/dosis`, administrada)).rejects.toMatchObject({
      status: 422,
    });
    const correccion = `${ruta}/dosis/${r.id}`;
    await api.enviar('PATCH', correccion, {
      ...administrada,
      motivo_correccion: 'Sin cambio de cantidad',
    });
    expect(await saldo()).toBe(1.5);
    await api.enviar('PATCH', correccion, {
      ...base,
      estado: 'omitida',
      motivo_correccion: 'Registro incorrecto',
    });
    expect(await saldo()).toBe(2);
    const hoy = fechaLocal();
    const rutaAgenda = `calendario?mascota_id=1&tipo=reposicion_stock&desde=${hoy}&hasta=${hoy}&incluir_atrasados=1`;
    expect((await api.get<{ eventos: Evento[] }>(rutaAgenda)).eventos.map((e) => e.id)).toContain(
      t.id,
    );
    await ajustarStock(50);
    expect(await saldo()).toBe(52);
    expect(
      (await api.get<{ eventos: Evento[] }>(rutaAgenda)).eventos.map((e) => e.id),
    ).not.toContain(t.id);
  });

  it('añade las muestras una sola vez y muestra contactos solo a miembros', async () => {
    await entrar();
    const anterior = await api.get<MascotaApi[]>('mascotas');
    const ambar = anterior.find((m) => m.nombre === 'Ámbar')!;
    await api.enviar('PATCH', 'mascotas/1', { nombre: 'Luna actualizada' });
    await entrar('cuidador');
    expect(await api.get(`mascotas/${ambar.id}/contactos-emergencia`)).toEqual([
      expect.objectContaining({ telefono: '+12025550129' }),
    ]);
    await expect(api.get('mascotas/1/contactos-emergencia')).rejects.toMatchObject({ status: 404 });
    await entrar();
    const despues = await api.get<MascotaApi[]>('mascotas');
    expect(despues.map((m) => m.id)).toEqual(anterior.map((m) => m.id));
    expect(despues[0].nombre).toBe('Luna actualizada');
  });
});
