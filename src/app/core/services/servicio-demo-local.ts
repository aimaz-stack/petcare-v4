import { Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Auditoria,
  Dosis,
  Evento,
  MascotaApi,
  RegistroSanitario,
  Tratamiento,
  Usuario,
  VersionTratamiento,
  fechaLocal,
} from '../../shared/models/api';
import {
  AgendaLocal,
  CentroLocal,
  CuentaLocal,
  DatosDemo,
  catalogosDemo,
  crearDatosDemo,
  cuidadorRefugioDemoId,
  mascotaVacia,
  prepararRefugio,
  refugioDemoId,
  separarRefugioDemo,
} from './demo-local-datos';
import { PermisoMascota, permisosMascota } from '../../shared/models/permisos';
import {
  AnimalRefugio,
  DocumentoSalida,
  MovimientoRefugio,
  PermisoRefugio,
  VistaRefugio,
  estadosRefugio,
  permisosRefugio,
  presenteEn,
} from '../../shared/models/refugio';
import { ActividadSanitaria, DatosEstadisticas, sumarDias } from '../../shared/models/estadisticas';
import { cantidadStock, formatosMedicamento, ResumenStock } from '../../shared/models/catalogos';
import { ampliarEjemplos } from './demo-local-ejemplos';
import { cabeceraDataUrl, validarArchivo } from '../../shared/models/archivos';

type Entrada = Record<string, unknown>;
const DATOS = 'petcare.demo.v1';
const SESION = 'petcare.demo.sesion.v1';
const copiar = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T;
const ahora = () => new Date().toISOString();
const texto = (valor: unknown) => String(valor ?? '').trim();
const nombreNormalizado = (valor: unknown) => texto(valor).replace(/\s+/g, ' ');
const abiertos = ['pendiente', 'programada', 'atrasada', 'pendiente_confirmacion'];
const recursosPersonales = ['mascotas', 'papelera', 'calendario', 'estadisticas', 'compartir'];
const plazoPapelera = 30 * 86400000;
const caducadaFecha = (eliminadoEn?: string | null) =>
  Boolean(eliminadoEn && Date.parse(eliminadoEn) + plazoPapelera <= Date.now());
const caducada = (m: MascotaApi) => caducadaFecha(m.eliminado_en);
const codigoDeUnUso = () =>
  crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-');
const permisosElegidos = (valor: unknown): PermisoMascota[] =>
  Array.isArray(valor)
    ? permisosMascota.filter((p) => valor.includes(p.clave)).map((p) => p.clave)
    : [];
function fallo(mensaje: string, status = 422): never {
  throw new HttpErrorResponse({ status, error: { message: mensaje } });
}
function requerido(d: Entrada, campo: string): string {
  const v = texto(d[campo]);
  if (!v) fallo(`El campo ${campo} es obligatorio.`);
  return v;
}
function telefono(valor: unknown): string | null {
  const s = texto(valor);
  if (!s) return null;
  const limpio = s.replace(/[\s().-]/g, '');
  if (!/^\+?\d{6,15}$/.test(limpio)) fallo('Introduce un teléfono de contacto válido.');
  return limpio;
}
async function fotografiaLocal(foto: Blob): Promise<string> {
  if (foto.size <= 350_000) {
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result));
      lector.onerror = () =>
        reject(
          new HttpErrorResponse({
            status: 422,
            error: { message: 'No se pudo leer la fotografía.' },
          }),
        );
      lector.readAsDataURL(foto);
    });
  }
  try {
    const imagen = await createImageBitmap(foto);
    try {
      const lienzo = document.createElement('canvas');
      const escala = Math.min(1, 960 / Math.max(imagen.width, imagen.height));
      lienzo.width = Math.max(1, Math.round(imagen.width * escala));
      lienzo.height = Math.max(1, Math.round(imagen.height * escala));
      lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      return lienzo.toDataURL('image/webp', 0.75);
    } finally {
      imagen.close();
    }
  } catch {
    return fallo('No se pudo leer la fotografía.');
  }
}
function fecha(valor: unknown): string {
  const s = texto(valor);
  const d = new Date(`${s}T12:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    Number.isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== s
  )
    fallo('La fecha no es válida.');
  return s;
}
function instante(valor: unknown): string {
  const d = new Date(texto(valor));
  if (Number.isNaN(d.getTime())) fallo('La fecha y hora no son válidas.');
  return d.toISOString();
}
function fechaLocalDe(d: Date): string {
  const anio = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}
function horaLocal(dia: string, hora: string): string {
  return new Date(`${dia}T${hora}:00`).toISOString();
}

/** Simulación exclusiva del navegador. No sustituye la autorización ni la persistencia de Laravel. */
@Injectable({ providedIn: 'root' })
export class ServicioDemoLocal {
  private cola: Promise<unknown> = Promise.resolve();
  private leer(): DatosDemo {
    let raw: string | null;
    try {
      raw = localStorage.getItem(DATOS);
    } catch {
      return fallo('Permite el almacenamiento local para usar la demostración.');
    }
    if (!raw) {
      const inicial = crearDatosDemo();
      catalogosDemo(inicial);
      return inicial;
    }
    try {
      const d = JSON.parse(raw) as DatosDemo;
      if (
        d.version !== 1 ||
        !Array.isArray(d.cuentas) ||
        !Array.isArray(d.mascotas) ||
        !Array.isArray(d.agenda)
      )
        throw new Error();
      const preparado = prepararRefugio(d);
      catalogosDemo(preparado);
      const migrado = separarRefugioDemo(preparado);
      const copropietarios = preparado.colaboradores.filter((c) => c.permiso === 'propietario');
      for (const c of copropietarios) {
        c.permiso = 'ayudante';
        c.permisos = permisosMascota.map((p) => p.clave);
      }
      const vencidas = preparado.mascotas.filter(caducada);
      vencidas.forEach((m) => this.purgarMascota(preparado, m.id));
      const colabVencidas = preparado.colaboradores.some((c) => caducadaFecha(c.eliminado_en));
      if (colabVencidas)
        preparado.colaboradores = preparado.colaboradores.filter(
          (c) => !caducadaFecha(c.eliminado_en),
        );
      if (migrado || vencidas.length || colabVencidas || copropietarios.length)
        this.guardar(preparado);
      return preparado;
    } catch {
      return fallo(
        'Los datos locales no se pueden leer. Restablece la demostración desde Mi cuenta o borra los datos del sitio.',
      );
    }
  }
  private guardar(d: DatosDemo): void {
    try {
      localStorage.setItem(DATOS, JSON.stringify(d));
    } catch {
      fallo(
        'No se han guardado los cambios: el almacenamiento está lleno o bloqueado. Prueba con una fotografía más pequeña.',
      );
    }
  }
  private cerrar(): void {
    sessionStorage.removeItem(SESION);
    localStorage.removeItem(SESION);
  }
  private abrir(id: number, recordar = false): void {
    this.cerrar();
    const s = JSON.stringify({ id, caduca: Date.now() + (recordar ? 30 * 86400000 : 8 * 3600000) });
    try {
      (recordar ? localStorage : sessionStorage).setItem(SESION, s);
    } catch {
      fallo('No se puede guardar la sesión en este navegador.');
    }
  }
  private usuario(d: DatosDemo): Usuario {
    try {
      const s = JSON.parse(
        sessionStorage.getItem(SESION) ?? localStorage.getItem(SESION) ?? 'null',
      );
      const u = s && s.caduca > Date.now() && d.cuentas.find((c) => c.usuario.id === s.id)?.usuario;
      if (u) return u;
    } catch {
      /* Una sesión inválida se trata como cerrada. */
    }
    this.cerrar();
    return fallo('Inicia sesión para acceder a tus mascotas.', 401);
  }
  private permiso(d: DatosDemo, m: MascotaApi, u: Usuario) {
    return m.propietario_id === u.id
      ? 'propietario'
      : d.colaboradores.find(
          (c) => c.mascota_id === m.id && c.usuario_id === u.id && !c.eliminado_en,
        )?.permiso;
  }
  private capacidades(d: DatosDemo, m: MascotaApi, u: Usuario): PermisoMascota[] {
    return this.permiso(d, m, u) === 'propietario'
      ? permisosMascota.map((p) => p.clave)
      : (d.colaboradores.find(
          (c) => c.mascota_id === m.id && c.usuario_id === u.id && !c.eliminado_en,
        )?.permisos ?? []);
  }
  private mascota(
    d: DatosDemo,
    id: number,
    u: Usuario,
    editar = false,
    eliminada = false,
  ): MascotaApi {
    const m = d.mascotas.find((m) => m.id === id && (eliminada || !m.eliminado_en));
    if (!m || !this.permiso(d, m, u)) return fallo('Mascota no encontrada.', 404);
    if (editar && this.permiso(d, m, u) !== 'propietario')
      fallo('Solo los propietarios pueden realizar este cambio.', 403);
    return m;
  }
  private presentar(d: DatosDemo, m: MascotaApi, u: Usuario): MascotaApi {
    return {
      ...m,
      especie: catalogosDemo(d).especies.find((e) => e.id === m.especie_id) ?? m.especie,
      permiso: this.permiso(d, m, u)!,
      permisos: this.capacidades(d, m, u),
      numero_propietarios:
        1 +
        d.colaboradores.filter((c) => c.mascota_id === m.id && c.permiso === 'propietario').length,
      restaurable: !!m.eliminado_en,
      alerta_stock: d.tratamientos.some((t) => {
        if (t.mascota_id !== m.id || t.estado !== 'en_curso') return false;
        const s = this.resumenStock(t, m);
        return Boolean(s && (s.alerta || s.unidades_disponibles <= 0));
      }),
    };
  }
  private presentarUsuario(u: Usuario): Usuario {
    return { ...u, espacio: u.espacio ?? 'personal' };
  }
  private exigirEspacio(u: Usuario, recurso: string) {
    const refugio = u.espacio === 'refugio';
    if ((!refugio && recurso === 'refugio') || (refugio && recursosPersonales.includes(recurso))) {
      fallo('Esta función no está disponible para tu tipo de cuenta.', 403);
    }
  }
  private purgarMascota(d: DatosDemo, id: number) {
    const tratamientos = new Set(
      d.tratamientos.filter((t) => t.mascota_id === id).map((t) => t.id),
    );
    d.mascotas = d.mascotas.filter((m) => m.id !== id);
    d.historial = d.historial.filter((r) => r.mascota_id !== id);
    d.tratamientos = d.tratamientos.filter((t) => t.mascota_id !== id);
    d.resoluciones = d.resoluciones.filter((r) => !tratamientos.has(r.tratamiento_id));
    d.agenda = d.agenda.filter((a) => a.mascota_id !== id);
    d.colaboradores = d.colaboradores.filter((c) => c.mascota_id !== id);
    d.codigos = d.codigos.filter((c) => c.mascota_id !== id);
    d.auditoria = d.auditoria.filter((a) => a.mascota_id !== id);
  }
  private desasignarTareas(d: DatosDemo, actor: Usuario, usuario: number, mascota?: number) {
    for (const a of d.agenda) {
      if (
        a.tipo !== 'tareas' ||
        a['eliminado_en'] ||
        !abiertos.includes(a.estado) ||
        a['responsable_id'] !== usuario ||
        (mascota !== undefined && a.mascota_id !== mascota)
      )
        continue;
      const anterior = copiar(a);
      a['responsable_id'] = null;
      this.auditar(d, actor, a.mascota_id, a.tipo, a.id, 'desasignar', anterior, a);
    }
  }
  private async hash(valor: string, sal: string): Promise<string> {
    const bytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(sal + ':' + valor),
    );
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  private async verificar(c: CuentaLocal | undefined, contrasena: unknown): Promise<boolean> {
    if (!c) return false;
    if (!c.hash && [1, 2, refugioDemoId, cuidadorRefugioDemoId].includes(c.usuario.id))
      return contrasena === 'Birtlh123.';
    return (await this.hash(String(contrasena ?? ''), c.sal)) === c.hash;
  }
  private async confirmar(d: DatosDemo, u: Usuario, entrada: Entrada): Promise<void> {
    if (
      !(await this.verificar(
        d.cuentas.find((c) => c.usuario.id === u.id),
        entrada['contrasena_actual'],
      ))
    )
      fallo('La contraseña actual no es correcta.');
  }
  private async credencial(c: CuentaLocal, clave: string): Promise<void> {
    c.sal = crypto.randomUUID();
    c.hash = await this.hash(clave, c.sal);
  }
  private clave(d: Entrada): string {
    const clave = requerido(d, 'contrasena');
    if (clave.length < 10 || !/[A-Za-z]/.test(clave) || !/\d/.test(clave))
      fallo('La contraseña necesita al menos 10 caracteres, letras y números.');
    if (clave !== d['contrasena_confirmation']) fallo('Las contraseñas no coinciden.');
    return clave;
  }
  private auditar(
    d: DatosDemo,
    u: Usuario,
    mascota: number,
    tipo: string,
    id: number,
    accion: string,
    anterior: unknown,
    nuevo: unknown,
    motivo: unknown = null,
  ): void {
    d.auditoria.unshift({
      id: d.siguienteId++,
      mascota_id: mascota,
      entidad_tipo: tipo,
      entidad_id: id,
      accion,
      autor: u.nombre,
      motivo: texto(motivo) || null,
      ocurrido_en: ahora(),
      valores_anteriores: copiar(anterior),
      valores_nuevos: copiar(nuevo),
    });
  }

  async get<T>(ruta: string): Promise<T> {
    await this.cola;
    const d = this.leer();
    const url = new URL(ruta, 'https://demo.invalid/');
    const p = url.pathname.split('/').filter(Boolean);
    const q = url.searchParams;
    if (p[0] === 'estado')
      return {
        aplicacion: 'PetCare',
        estado: 'disponible',
        base_de_datos_habilitada: true,
        modo: 'demo',
      } as T;
    const u = this.usuario(d);
    let resultado: unknown;
    this.exigirEspacio(u, p[0]);
    if (p[0] === 'yo') {
      if (ampliarEjemplos(d)) this.guardar(d);
      resultado = this.presentarUsuario(u);
    } else if (p[0] === 'especies') resultado = catalogosDemo(d).especies;
    else if (p[0] === 'razas')
      resultado = catalogosDemo(d).razas.filter(
        (r) => !q.has('especie_id') || r.especie_id === Number(q.get('especie_id')),
      );
    else if (p[0] === 'medicamentos') resultado = catalogosDemo(d).medicamentos;
    else if (p[0] === 'refugio') resultado = this.leerRefugio(d, u, p, q);
    else if (p[0] === 'estadisticas') resultado = this.estadisticas(d, u, q);
    else if (p[0] === 'calendario') resultado = this.calendario(d, u, q);
    else if (p[0] === 'papelera' && p[1] === 'colaboraciones')
      resultado = d.colaboradores
        .filter((c) => c.eliminado_en && c.eliminado_por_id === u.id)
        .flatMap((c) => {
          const m = d.mascotas.find((x) => x.id === c.mascota_id && !x.eliminado_en);
          if (!m || (c.usuario_id !== u.id && m.propietario_id !== u.id)) return [];
          const nombre =
            d.cuentas.find((a) => a.usuario.id === c.usuario_id)?.usuario.nombre ?? c.nombre;
          return [
            {
              ...c,
              nombre,
              mascota_nombre: m.nombre,
              mascota_foto_url: m.foto_url,
              es_propia: c.usuario_id === u.id,
              restaurable: !caducadaFecha(c.eliminado_en),
            },
          ];
        });
    else if (p[0] === 'papelera')
      resultado = d.mascotas
        .filter((m) => m.eliminado_en && m.propietario_id === u.id)
        .map((m) => this.presentar(d, m, u));
    else if (p[0] === 'mascotas' && !p[1])
      resultado = d.mascotas
        .filter((m) => !m.eliminado_en && this.permiso(d, m, u))
        .map((m) => this.presentar(d, m, u));
    else if (p[0] === 'mascotas') {
      const m = this.mascota(d, Number(p[1]), u);
      if (!p[2]) resultado = this.presentar(d, m, u);
      else if (p[2] === 'historial')
        resultado = d.historial
          .filter(
            (r) =>
              r.mascota_id === m.id &&
              !r['eliminado_en'] &&
              (!q.get('tipo') || r.clase === q.get('tipo')),
          )
          .map((r) => ({ ...r, puede_editar: this.capacidades(d, m, u).includes('historial') }))
          .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
      else if (p[2] === 'tratamientos') {
        if (p[4] === 'dosis') {
          const t = d.tratamientos.find((t) => t.id === Number(p[3]) && t.mascota_id === m.id);
          if (!t) fallo('Tratamiento no encontrado.', 404);
          resultado = this.dosis(d, t, q);
        } else
          resultado = d.tratamientos
            .filter((t) => t.mascota_id === m.id)
            .map((t) => this.presentarTratamiento(d, m, t));
      } else if (p[2] === 'agenda')
        resultado = d.agenda.filter(
          (a) => a.mascota_id === m.id && a.tipo === p[3] && !a['eliminado_en'],
        );
      else if (p[2] === 'contactos-emergencia') {
        resultado = d.cuentas
          .filter(
            (c) => c.usuario.telefono_emergencia && this.permiso(d, m, c.usuario) === 'propietario',
          )
          .map((c) => ({ nombre: c.usuario.nombre, telefono: c.usuario.telefono_emergencia }));
      } else if (p[2] === 'colaboradores')
        resultado = {
          propietario: {
            usuario_id: m.propietario_id,
            nombre:
              d.cuentas.find((c) => c.usuario.id === m.propietario_id)?.usuario.nombre ??
              'Propietario',
            permiso: 'propietario',
          },
          colaboradores: d.colaboradores
            .filter((c) => c.mascota_id === m.id && !c.eliminado_en)
            .map((c) => ({
              ...c,
              nombre:
                d.cuentas.find((a) => a.usuario.id === c.usuario_id)?.usuario.nombre ?? c.nombre,
            })),
        };
      else if (p[2] === 'codigos') {
        this.mascota(d, m.id, u, true);
        resultado = d.codigos.filter((c) => c.mascota_id === m.id).map(({ codigo, ...c }) => c);
      } else if (p[2] === 'auditoria') {
        this.mascota(d, m.id, u, true);
        const filas = d.auditoria.filter((a) => a.mascota_id === m.id);
        const pagina = Math.max(1, Number(q.get('page')) || 1);
        resultado = {
          data: filas.slice((pagina - 1) * 20, pagina * 20),
          last_page: Math.max(1, Math.ceil(filas.length / 20)),
        };
      } else fallo('Recurso no disponible en la demostración.', 404);
    } else fallo('Recurso no encontrado.', 404);
    return copiar(resultado) as T;
  }

  enviar<T>(metodo: 'POST' | 'PATCH' | 'DELETE', ruta: string, datos: unknown = {}): Promise<T> {
    const tarea = this.cola.then(() => this.escribir(metodo, ruta, datos));
    this.cola = tarea.catch(() => undefined);
    return tarea as Promise<T>;
  }
  private async escribir(metodo: string, ruta: string, datos: unknown): Promise<unknown> {
    const d = this.leer();
    const p = ruta.split('?')[0].split('/');
    const entrada = (datos instanceof FormData ? {} : (datos ?? {})) as Entrada;
    if (ruta === 'cierre-sesion') {
      this.cerrar();
      return {};
    }
    if (ruta === 'inicio-sesion') {
      const c = d.cuentas.find(
        (c) => c.usuario.correo.toLowerCase() === texto(entrada['correo']).toLowerCase(),
      );
      if (!(await this.verificar(c, entrada['contrasena'])))
        fallo('El correo o la contraseña no son correctos.');
      ampliarEjemplos(d);
      this.guardar(d);
      this.abrir(c!.usuario.id, entrada['recordar'] === true);
      return this.presentarUsuario(c!.usuario);
    }
    if (ruta === 'registro') {
      const correo = requerido(entrada, 'correo').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))
        fallo('Introduce un correo electrónico válido.');
      if (d.cuentas.some((c) => c.usuario.correo.toLowerCase() === correo))
        fallo('Ya existe una cuenta local con este correo.');
      const espacio = entrada['espacio'] ?? 'personal';
      if (espacio !== 'personal' && espacio !== 'refugio')
        fallo('Selecciona un espacio de trabajo válido.');
      const c: CuentaLocal = {
        usuario: {
          id: d.siguienteId++,
          nombre: requerido(entrada, 'nombre'),
          correo,
          espacio,
        },
        sal: '',
        hash: '',
      };
      if (espacio === 'refugio') {
        if (entrada['modo_refugio'] === 'crear') {
          const nombre = nombreNormalizado(requerido(entrada, 'nombre_refugio'));
          if (nombre.length > 100) fallo('El nombre del refugio no puede superar 100 caracteres.');
          d.refugio.centros!.push({ id: d.siguienteId++, gestor_id: c.usuario.id, nombre });
        } else if (entrada['modo_refugio'] === 'unirse')
          this.canjearInvitacionRefugio(d, c.usuario, entrada);
        else fallo('Elige crear un refugio o unirte con una invitación.');
      }
      await this.credencial(c, this.clave(entrada));
      d.cuentas.push(c);
      this.guardar(d);
      this.abrir(c.usuario.id);
      return { usuario: this.presentarUsuario(c.usuario) };
    }
    const u = this.usuario(d);
    let resultado: unknown = {};
    this.exigirEspacio(u, p[0]);
    if (ruta === 'yo') {
      await this.confirmar(d, u, entrada);
      if (metodo === 'DELETE') {
        if (d.mascotas.some((m) => !m.eliminado_en && this.permiso(d, m, u) === 'propietario'))
          fallo('Elimina primero las mascotas de tu cuenta.');
        if (u.id === 1 || u.id === refugioDemoId)
          fallo('La cuenta gestora de la demostración no se puede eliminar.');
        const centro = d.refugio.centros?.find((c) => c.gestor_id === u.id);
        if (centro) {
          const delCentro = d.refugio.animales.filter((a) => a.centro_id === centro.id);
          if (delCentro.some((a) => presenteEn(a))) {
            fallo('Registra primero la salida de todos los animales del refugio.');
          }
          const ids = new Set(delCentro.map((a) => a.mascota.id));
          ids.forEach((id) => this.purgarMascota(d, id));
          d.refugio.animales = d.refugio.animales.filter((a) => !ids.has(a.mascota.id));
          d.refugio.documentos = d.refugio.documentos?.filter((doc) => !ids.has(doc.mascota.id));
          d.refugio.cuidadores = d.refugio.cuidadores.filter((c) => c.centro_id !== centro.id);
          d.refugio.centros = d.refugio.centros?.filter((c) => c.id !== centro.id);
          d.refugio.invitaciones = d.refugio.invitaciones?.filter((i) => i.centro_id !== centro.id);
        }
        d.mascotas
          .filter((m) => m.eliminado_en && m.propietario_id === u.id)
          .forEach((m) => this.purgarMascota(d, m.id));
        this.desasignarTareas(d, u, u.id);
        d.cuentas = d.cuentas.filter((c) => c.usuario.id !== u.id);
        d.colaboradores = d.colaboradores.filter((c) => c.usuario_id !== u.id);
        d.refugio.cuidadores = d.refugio.cuidadores.filter((c) => c.usuario_id !== u.id);
        this.guardar(d);
        this.cerrar();
        return {};
      }
      const correo = requerido(entrada, 'correo').toLowerCase();
      if (correo !== u.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))
        fallo('Introduce un correo electrónico válido.');
      if (d.cuentas.some((c) => c.usuario.id !== u.id && c.usuario.correo.toLowerCase() === correo))
        fallo('Este correo ya está en uso.');
      u.nombre = requerido(entrada, 'nombre');
      u.correo = correo;
      if ('telefono_emergencia' in entrada)
        u.telefono_emergencia = telefono(entrada['telefono_emergencia']);
      resultado = this.presentarUsuario(u);
    } else if (ruta === 'contrasena') {
      await this.confirmar(d, u, entrada);
      await this.credencial(
        d.cuentas.find((c) => c.usuario.id === u.id)!,
        this.clave(entrada),
      );
    } else if (['especies', 'razas', 'medicamentos'].includes(ruta) && metodo === 'POST') {
      resultado = this.altaCatalogo(d, ruta, entrada);
    } else if (p[0] === 'refugio') {
      resultado = this.escribirRefugio(d, u, p, metodo, entrada);
    } else if (p[0] === 'compartir') {
      const c = d.codigos.find((c) => c.codigo === texto(entrada['codigo']).toUpperCase());
      if (!c || c.usado_en || c.cancelado_en || c.caduca_en <= ahora())
        fallo('El código no existe en este navegador, ha caducado o ya se ha usado.');
      const m = d.mascotas.find((m) => m.id === c.mascota_id && !m.eliminado_en);
      if (!m) fallo('Mascota no encontrada.', 404);
      if (p[1] === 'consultar')
        return {
          nombre: m.nombre,
          permiso: c.permiso,
          permisos: c.permisos ?? [],
          caduca_en: c.caduca_en,
        };
      if (this.permiso(d, m, u)) fallo('Ya tienes acceso a esta mascota.');
      const previo = d.colaboradores.find((a) => a.mascota_id === m.id && a.usuario_id === u.id);
      if (previo) {
        delete previo.eliminado_en;
        delete previo.eliminado_por_id;
        previo.nombre = u.nombre;
        previo.permiso = c.permiso;
        previo.permisos = c.permisos ?? [];
        previo.invitado_por_id = c.creado_por_id;
        previo.creado_en = ahora();
      } else {
        d.colaboradores.push({
          mascota_id: m.id,
          usuario_id: u.id,
          nombre: u.nombre,
          permiso: c.permiso,
          permisos: c.permisos ?? [],
          invitado_por_id: c.creado_por_id,
          creado_en: ahora(),
        });
      }
      c.usado_en = ahora();
      resultado = { mascota_id: m.id };
    } else if (p[0] === 'mascotas' && !p[1]) {
      const m = this.validarMascota(d, entrada, mascotaVacia(d.siguienteId++, u.id));
      d.mascotas.push(m);
      this.registrarPesoFicha(d, m, u);
      resultado = this.presentar(d, m, u);
      this.auditar(d, u, m.id, 'mascotas', m.id, 'crear', null, m);
    } else if (p[0] === 'mascotas') {
      if (p[2] === 'restaurar' && metodo === 'POST') {
        const m = d.mascotas.find(
          (m) =>
            m.id === Number(p[1]) && m.propietario_id === u.id && m.eliminado_en && !caducada(m),
        );
        if (!m) fallo('No se encontró una mascota recuperable.', 404);
        const anterior = copiar(m);
        m.eliminado_en = null;
        this.auditar(d, u, m.id, 'mascotas', m.id, 'restaurar', anterior, m);
        this.guardar(d);
        return this.presentar(d, m, u);
      }
      if (p[2] === 'colaboradores' && p[4] === 'restaurar' && metodo === 'POST') {
        this.restaurarAcceso(d, Number(p[1]), u, Number(p[3]));
        this.guardar(d);
        return {};
      }
      const abandonar = metodo === 'DELETE' && p[2] === 'colaboradores' && Number(p[3]) === u.id;
      const capacidad: PermisoMascota | undefined =
        p[2] === 'historial'
          ? 'historial'
          : p[2] === 'agenda' && p[3] === 'tareas' && p[5] === 'resolver' && metodo === 'POST'
            ? 'agenda'
            : p[2] === 'tratamientos'
              ? p[4] === 'dosis'
                ? 'dosis'
                : 'tratamientos'
              : undefined;
      const m = this.mascota(d, Number(p[1]), u, !abandonar && !capacidad);
      if (capacidad && !this.capacidades(d, m, u).includes(capacidad))
        fallo('No tienes permiso para realizar este cambio.', 403);
      if (!p[2]) {
        const anterior = copiar(m);
        if (metodo === 'DELETE') {
          await this.confirmar(d, u, entrada);
          const otros = d.colaboradores.filter(
            (c) => c.mascota_id === m.id && c.permiso === 'propietario' && c.usuario_id !== u.id,
          );
          if (m.propietario_id !== u.id)
            d.colaboradores = d.colaboradores.filter(
              (c) => !(c.mascota_id === m.id && c.usuario_id === u.id),
            );
          else if (otros.length) {
            m.propietario_id = otros[0].usuario_id;
            d.colaboradores = d.colaboradores.filter(
              (c) => !(c.mascota_id === m.id && c.usuario_id === m.propietario_id),
            );
          } else {
            m.eliminado_en = ahora();
            for (const codigo of d.codigos.filter((c) => c.mascota_id === m.id && !c.usado_en))
              codigo.cancelado_en ??= m.eliminado_en;
          }
          if (!m.eliminado_en) this.desasignarTareas(d, u, u.id, m.id);
        } else {
          Object.assign(m, this.validarMascota(d, entrada, m));
          if (m.peso_actual_kg !== anterior.peso_actual_kg) this.registrarPesoFicha(d, m, u);
          resultado = this.presentar(d, m, u);
        }
        this.auditar(
          d,
          u,
          m.id,
          'mascotas',
          m.id,
          metodo === 'DELETE' ? 'eliminar' : 'actualizar',
          anterior,
          m,
        );
      } else if (p[2] === 'fotografia') {
        if (metodo === 'DELETE') m.foto_url = null;
        else {
          const foto = datos instanceof FormData ? datos.get('fotografia') : null;
          if (
            !(foto instanceof Blob) ||
            !['image/jpeg', 'image/png', 'image/webp'].includes(foto.type)
          )
            fallo('Selecciona una imagen JPEG, PNG o WebP.');
          if (foto.size > 5 * 1024 * 1024) fallo('La fotografía no puede superar 5 MB.');
          m.foto_url = await fotografiaLocal(foto);
        }
        resultado = this.presentar(d, m, u);
      } else if (p[2] === 'historial')
        resultado = this.escribirHistorial(d, u, m, p, metodo, entrada);
      else if (p[2] === 'agenda') resultado = this.escribirAgenda(d, u, m, p, metodo, entrada);
      else if (p[2] === 'tratamientos')
        resultado = this.escribirTratamiento(d, u, m, p, metodo, entrada);
      else if (p[2] === 'codigos') {
        if (metodo === 'DELETE') {
          const c = d.codigos.find((c) => c.id === Number(p[3]) && c.mascota_id === m.id);
          if (!c) fallo('Código no encontrado.', 404);
          c.cancelado_en = ahora();
        } else {
          await this.confirmar(d, u, entrada);
          const permiso = entrada['permiso'] ?? 'ayudante';
          if (permiso !== 'ayudante')
            fallo(
              'Solo puede haber un propietario por mascota. Invita a la persona como colaboradora.',
            );
          const codigo = codigoDeUnUso();
          d.codigos.push({
            id: d.siguienteId++,
            mascota_id: m.id,
            codigo,
            permiso,
            permisos: permiso === 'ayudante' ? permisosElegidos(entrada['permisos']) : [],
            creado_por_id: u.id,
            caduca_en: new Date(Date.now() + 20 * 60000).toISOString(),
            usado_en: null,
            cancelado_en: null,
          });
          resultado = { codigo };
        }
      } else if (p[2] === 'colaboradores') {
        await this.cambiarAcceso(d, m, u, Number(p[3]), metodo, entrada);
      } else fallo('Operación no disponible en la demostración.', 404);
    } else fallo('Operación no encontrada.', 404);
    this.guardar(d);
    return copiar(resultado);
  }

  private altaCatalogo(d: DatosDemo, tipo: string, e: Entrada) {
    const c = catalogosDemo(d);
    const nombre = nombreNormalizado(requerido(e, 'nombre'));
    if (nombre.length > 100) fallo('El nombre del catálogo no puede superar 100 caracteres.');
    const clave = (s: string) => nombreNormalizado(s).normalize('NFC').toLocaleLowerCase('es');
    const igual = (s: string) => clave(s) === clave(nombre);
    if (tipo === 'especies') {
      if (c.especies.some((x) => igual(x.nombre))) fallo('Ya existe una entrada con ese nombre.');
      const especie = { id: d.siguienteId++, nombre, codigo: `especie-${d.siguienteId - 1}` };
      c.especies.push(especie);
      return especie;
    }
    if (tipo === 'razas') {
      const especie_id = Number(e['especie_id']);
      if (!c.especies.some((x) => x.id === especie_id)) fallo('Selecciona una especie.');
      if (c.razas.some((x) => x.especie_id === especie_id && igual(x.nombre)))
        fallo('Ya existe una entrada con ese nombre.');
      const raza = { id: d.siguienteId++, nombre, especie_id };
      c.razas.push(raza);
      return raza;
    }
    const formato = texto(e['formato']);
    if (!formatosMedicamento.includes(formato))
      fallo('Selecciona un formato de medicamento válido.');
    if (c.medicamentos.some((x) => igual(x.nombre) && x.formato === formato))
      fallo('Ya existe una entrada con ese nombre y formato.');
    const unidades =
      e['unidades_por_envase'] == null || e['unidades_por_envase'] === ''
        ? null
        : this.cantidad(e['unidades_por_envase'], false);
    const medicamento = {
      id: d.siguienteId++,
      nombre,
      principio_activo: nombreNormalizado(e['principio_activo']) || null,
      formato,
      unidades_por_envase: unidades,
    };
    c.medicamentos.push(medicamento);
    return medicamento;
  }

  private async cambiarAcceso(
    d: DatosDemo,
    m: MascotaApi,
    actor: Usuario,
    id: number,
    metodo: string,
    e: Entrada,
  ) {
    const principal = id === m.propietario_id;
    let c = d.colaboradores.find(
      (a) => a.mascota_id === m.id && a.usuario_id === id && !a.eliminado_en,
    );
    const previo = principal ? 'propietario' : c?.permiso;
    if (!previo) fallo('No se encontró el vínculo con esta mascota.', 404);
    if (id === actor.id && (metodo !== 'DELETE' || previo !== 'ayudante'))
      fallo('Usa la ficha para salir como propietario.', 403);
    if (principal) fallo('El acceso del propietario no se puede cambiar ni retirar.', 403);
    const nuevo = metodo === 'DELETE' ? null : (e['permiso'] ?? previo);
    if (metodo !== 'DELETE' && (metodo !== 'PATCH' || nuevo !== 'ayudante'))
      fallo('Solo puede haber un propietario por mascota.');
    if (nuevo === null && c) {
      c.eliminado_en = ahora();
      c.eliminado_por_id = actor.id;
      this.desasignarTareas(d, actor, id, m.id);
    } else if (c && (nuevo === 'ayudante' || nuevo === 'propietario')) {
      c.permiso = nuevo;
      c.permisos = nuevo === 'ayudante' ? permisosElegidos(e['permisos']) : [];
    }
    this.auditar(
      d,
      actor,
      m.id,
      'colaboradores',
      id,
      nuevo ? 'actualizar' : 'revocar',
      previo,
      nuevo,
    );
  }

  private restaurarAcceso(d: DatosDemo, mascotaId: number, actor: Usuario, id: number) {
    const m = d.mascotas.find((x) => x.id === mascotaId && !x.eliminado_en);
    if (!m) fallo('Mascota no encontrada.', 404);
    const c = d.colaboradores.find(
      (a) => a.mascota_id === m.id && a.usuario_id === id && Boolean(a.eliminado_en),
    );
    if (!c) fallo('No se encontró una colaboración recuperable.', 404);
    if (c.eliminado_por_id !== actor.id || (id !== actor.id && m.propietario_id !== actor.id))
      fallo('Solo quien eliminó esta colaboración puede restaurarla.', 403);
    if (caducadaFecha(c.eliminado_en))
      fallo('El plazo de 30 días para restaurar esta colaboración ha caducado.');
    delete c.eliminado_en;
    delete c.eliminado_por_id;
    this.auditar(d, actor, m.id, 'colaboradores', id, 'restaurar', null, c.permiso);
  }

  private accesoRefugio(d: DatosDemo, u: Usuario): VistaRefugio & { centro?: CentroLocal } {
    if (u.espacio !== 'refugio') return { gestor: false, permisos: [], animales: [] };
    const propio = d.refugio.centros?.find((c) => c.gestor_id === u.id);
    const acceso = d.refugio.cuidadores.find((c) => c.usuario_id === u.id);
    const centro = propio ?? d.refugio.centros?.find((c) => c.id === acceso?.centro_id);
    if (!centro) return { gestor: false, permisos: [], animales: [] };
    const gestor = !!propio;
    return {
      centro,
      gestor,
      nombre: centro.nombre,
      permisos: gestor ? permisosRefugio.map((p) => p.clave) : (acceso?.permisos ?? []),
      animales: d.refugio.animales.filter(
        (a) =>
          a.centro_id === centro.id &&
          (gestor || acceso?.todos || acceso?.animal_ids.includes(a.mascota.id)),
      ),
    };
  }

  private canjearInvitacionRefugio(d: DatosDemo, u: Usuario, e: Entrada) {
    if (this.accesoRefugio(d, u).centro) fallo('Tu cuenta ya pertenece a un refugio.');
    const codigo = requerido(e, 'codigo_refugio').toUpperCase();
    const invitacion = d.refugio.invitaciones?.find(
      (i) => i.codigo === codigo && i.correo === u.correo.toLowerCase() && i.caduca_en > ahora(),
    );
    const centro = d.refugio.centros?.find((c) => c.id === invitacion?.centro_id);
    if (!invitacion || !centro) fallo('La invitación no es válida para este correo o ha caducado.');
    const { centro_id, permisos, todos, animal_ids } = invitacion;
    d.refugio.cuidadores.push({ centro_id, usuario_id: u.id, permisos, todos, animal_ids });
    d.refugio.invitaciones = d.refugio.invitaciones?.filter((i) => i !== invitacion);
  }

  private animalRefugio(vista: VistaRefugio, id: string): AnimalRefugio {
    return (
      vista.animales.find((a) => a.mascota.id === Number(id)) ??
      fallo('Animal no encontrado en el refugio.', 404)
    );
  }

  private leerRefugio(d: DatosDemo, u: Usuario, p: string[], q: URLSearchParams): unknown {
    const { centro, ...vista } = this.accesoRefugio(d, u);
    if (!p[1]) return vista;
    if (p[1] === 'agenda') {
      const activos = new Map(
        vista.animales.filter((a) => presenteEn(a)).map((a) => [a.mascota.id, a]),
      );
      const resultado = this.calendario(
        d,
        u,
        q,
        [...activos.values()].map((a) => a.mascota),
        false,
      );
      const eventos = resultado.eventos.filter((e) =>
        presenteEn(activos.get(e.mascota_id)!, e.fecha),
      );
      return { eventos: eventos.slice(0, 1000), limitado: eventos.length > 1000 };
    }
    if (p[1] === 'cuidadores') {
      if (!vista.gestor) fallo('Solo la cuenta gestora puede gestionar cuidadores.', 403);
      return d.refugio.cuidadores
        .filter((c) => c.centro_id === centro?.id)
        .flatMap((c) => {
          const usuario = d.cuentas.find(
            (a) => a.usuario.id === c.usuario_id && a.usuario.espacio === 'refugio',
          )?.usuario;
          return usuario ? [{ ...c, nombre: usuario.nombre, correo: usuario.correo }] : [];
        });
    }
    if (p[1] === 'animales') {
      const animal = this.animalRefugio(vista, p[2]);
      const m = animal.mascota;
      if (!p[3]) return animal;
      if (p[3] === 'contactos-emergencia') return [];
      if (p[3] === 'salidas') {
        const salida = animal.movimientos.find((m) => m.tipo === 'salida' && m.id === Number(p[4]));
        if (!salida) fallo('Documento de salida no encontrado.', 404);
        return (
          d.refugio.documentos?.find((r) => r.mascota.id === m.id && r.salida.id === salida.id) ??
          this.documentoSalida(d, m, salida)
        );
      }
      if (p[3] === 'historial')
        return d.historial
          .filter((r) => r.mascota_id === m.id && !r['eliminado_en'])
          .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
      if (p[3] === 'tratamientos') {
        const tratamientos = d.tratamientos.filter((t) => t.mascota_id === m.id);
        if (p[5] === 'dosis') {
          const t =
            tratamientos.find((t) => t.id === Number(p[4])) ??
            fallo('Tratamiento no encontrado.', 404);
          return this.dosis(d, t, q).filter(
            (dosis) =>
              dosis.resolucion ||
              presenteEn(animal, fechaLocalDe(new Date(dosis.fecha_hora_programada))),
          );
        }
        return tratamientos.map((t) => this.presentarTratamiento(d, m, t));
      }
    }
    return fallo('Recurso no disponible en la demostración.', 404);
  }

  private escribirRefugio(
    d: DatosDemo,
    u: Usuario,
    p: string[],
    metodo: string,
    e: Entrada,
  ): unknown {
    const vista = this.accesoRefugio(d, u);
    if (p[1] === 'unirse' && !p[2] && metodo === 'POST') {
      this.canjearInvitacionRefugio(d, u, e);
      return {};
    }
    const centro = vista.centro;
    if (!centro) fallo('Tu cuenta aún no pertenece a un refugio.', 403);
    const exigir = (permiso: PermisoRefugio) => {
      if (!vista.permisos.includes(permiso))
        fallo('No tienes permiso para realizar este cambio.', 403);
    };
    if (p[1] === 'cuidadores' || p[1] === 'invitaciones') {
      if (!vista.gestor) fallo('Solo la cuenta gestora puede gestionar cuidadores.', 403);
      if (p[1] === 'cuidadores') {
        const actual = d.refugio.cuidadores.find(
          (c) => c.centro_id === centro.id && c.usuario_id === Number(p[2]),
        );
        if (!actual) fallo('No se encontró el acceso de este cuidador.', 404);
        if (metodo === 'DELETE') {
          vista.animales.forEach((a) =>
            this.desasignarTareas(d, u, actual.usuario_id, a.mascota.id),
          );
          d.refugio.cuidadores = d.refugio.cuidadores.filter((c) => c !== actual);
          return {};
        }
        if (metodo !== 'PATCH') fallo('Operación no disponible en la demostración.', 404);
        const acceso = this.permisosInvitacion(vista, e);
        if (!acceso.todos)
          for (const a of vista.animales) {
            if (!acceso.animal_ids.includes(a.mascota.id))
              this.desasignarTareas(d, u, actual.usuario_id, a.mascota.id);
          }
        Object.assign(actual, acceso);
        return {};
      }
      if (metodo !== 'POST' || p[2]) fallo('Operación no disponible en la demostración.', 404);
      const correo = requerido(e, 'correo').toLowerCase();
      const cuenta = d.cuentas.find((c) => c.usuario.correo.toLowerCase() === correo)?.usuario;
      if (
        cuenta
          ? cuenta.espacio !== 'refugio' || this.accesoRefugio(d, cuenta).centro
          : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
      ) {
        fallo('Usa un correo válido que no pertenezca a una cuenta personal ni a otro equipo.');
      }
      const acceso = this.permisosInvitacion(vista, e);
      const codigo = codigoDeUnUso();
      const caduca_en = new Date(Date.now() + 24 * 3600000).toISOString();
      d.refugio.invitaciones = (d.refugio.invitaciones ?? []).filter(
        (i) => i.caduca_en > ahora() && (i.centro_id !== centro.id || i.correo !== correo),
      );
      d.refugio.invitaciones.push({ ...acceso, centro_id: centro.id, correo, codigo, caduca_en });
      return { codigo, caduca_en };
    }
    if (p[1] !== 'animales') return fallo('Operación no disponible en la demostración.', 404);
    const estado = (previo: AnimalRefugio['estado'] = 'ingreso') => {
      if (!e['estado']) return previo;
      return (
        estadosRefugio.find((s) => s.clave === e['estado'])?.clave ??
        fallo('Estado de cuidado no válido.')
      );
    };
    const movimiento = (tipo: 'entrada' | 'salida', ultimo?: string) => {
      const dia = fecha(requerido(e, 'fecha'));
      if (dia > fechaLocal() || (ultimo && dia < ultimo))
        fallo('La fecha debe estar entre el último movimiento y hoy.');
      return {
        id: d.siguienteId++,
        tipo,
        fecha: dia,
        procedencia_destino: requerido(e, 'procedencia_destino'),
        motivo: requerido(e, 'motivo'),
        autor: u.nombre,
        adopcion: tipo === 'salida' && e['adopcion'] === true,
      };
    };
    if (!p[2] && metodo === 'POST') {
      exigir('movimientos');
      const base = mascotaVacia(d.siguienteId++, centro.gestor_id);
      const mascota = this.validarMascota(d, e, base);
      const animal = {
        mascota,
        centro_id: centro.id,
        estado: estado(),
        movimientos: [movimiento('entrada')],
      };
      d.refugio.animales.push(animal);
      // Si la persona solo ve asignaciones, puede seguir atendiendo al animal que acaba de ingresar.
      const cuidador = d.refugio.cuidadores.find((c) => c.usuario_id === u.id);
      if (cuidador && !cuidador.todos) cuidador.animal_ids.push(mascota.id);
      return animal;
    }
    const animal = this.animalRefugio(vista, p[2]);
    const m = animal.mascota;
    if (!p[3] && metodo === 'PATCH') {
      exigir('ficha');
      Object.assign(m, this.validarMascota(d, e, m));
      return animal;
    }
    if (p[3] === 'movimientos' && metodo === 'POST') {
      exigir('movimientos');
      const tipo = e['tipo'];
      if (
        (tipo !== 'entrada' && tipo !== 'salida') ||
        tipo !== (presenteEn(animal) ? 'salida' : 'entrada')
      )
        return fallo('El animal ya tiene un movimiento de ese tipo.');
      const registro = movimiento(tipo, animal.movimientos.at(-1)?.fecha);
      animal.movimientos.push(registro);
      if (tipo === 'salida')
        (d.refugio.documentos ??= []).push(this.documentoSalida(d, m, registro));
      if (tipo === 'salida' && e['cerrar_cuidados'] === true) {
        const cierre = ahora();
        for (const t of d.tratamientos.filter(
          (t) => t.mascota_id === m.id && t.estado === 'en_curso',
        )) {
          t.estado = 'finalizado';
          t.version_actual.vigor_hasta_en = cierre;
          t.versiones.find((v) => v.id === t.version_actual.id)!.vigor_hasta_en = cierre;
          this.auditar(d, u, m.id, 'tratamientos', t.id, 'cerrar', null, t, 'Salida del refugio');
        }
        for (const a of d.agenda.filter(
          (a) => a.mascota_id === m.id && !a['eliminado_en'] && abiertos.includes(a.estado),
        )) {
          a.estado = 'cancelada';
          a['cancelado_en'] = cierre;
          a['resuelto_en'] = cierre;
          this.auditar(d, u, m.id, a.tipo, a.id, 'resolver', null, a, 'Salida del refugio');
        }
      }
      if (tipo === 'entrada') animal.estado = estado();
      return animal;
    }
    if (!presenteEn(animal))
      return fallo('El animal debe estar en el refugio para registrar cuidados.');
    if (p[3] === 'estado' && metodo === 'PATCH') {
      exigir('movimientos');
      animal.estado = estado(animal.estado);
      return animal;
    }
    const ruta = ['mascotas', String(m.id), ...p.slice(3)];
    if (p[3] === 'historial' && p[4] === 'consultas' && metodo === 'POST' && !p[5]) {
      exigir('consultas');
      return this.escribirHistorial(d, u, m, ruta, metodo, e);
    }
    if (
      p[3] === 'agenda' &&
      p[4] === 'citas' &&
      metodo === 'POST' &&
      (!p[5] || p[5] === 'resolver')
    ) {
      exigir('consultas');
      return this.escribirAgenda(d, u, m, ruta, metodo, e, true);
    }
    if (p[3] === 'tratamientos' && (metodo === 'POST' || metodo === 'PATCH')) {
      exigir(p[5] === 'dosis' ? 'dosis' : 'tratamientos');
      if (p[5] === 'dosis' && metodo === 'POST') {
        const dia = fechaLocalDe(new Date(instante(requerido(e, 'fecha_hora_programada'))));
        if (!presenteEn(animal, dia))
          fallo('La dosis debe corresponder a una estancia del animal.');
      }
      return this.escribirTratamiento(d, u, m, ruta, metodo, e);
    }
    return fallo('Operación no disponible en la demostración.', 404);
  }

  private documentoSalida(d: DatosDemo, m: MascotaApi, salida: MovimientoRefugio): DocumentoSalida {
    const hasta = horaLocal(sumarDias(salida.fecha, 1), '00:00');
    const historial = d.historial
      .filter(
        (r) => r.mascota_id === m.id && !r['eliminado_en'] && (!r.fecha || r.fecha <= salida.fecha),
      )
      .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
    const tratamientos = d.tratamientos
      .filter((t) => t.mascota_id === m.id)
      .flatMap((t) => {
        const versiones = t.versiones.filter(
          (v) => v.vigor_desde_en < hasta && v.fecha_inicio <= salida.fecha,
        );
        const version_actual = versiones.at(-1);
        if (!version_actual) return [];
        const { id, mascota_id, nombre, tipo, estado, creado_por_id, medicamento_id } = t;
        return [
          {
            id,
            mascota_id,
            nombre,
            tipo,
            estado,
            creado_por_id,
            medicamento_id,
            version_actual,
            versiones,
          },
        ];
      });
    return copiar({ mascota: { ...m, foto_url: null }, salida, historial, tratamientos });
  }

  private permisosInvitacion(vista: VistaRefugio, e: Entrada) {
    const ids = new Set(Array.isArray(e['animal_ids']) ? e['animal_ids'].map(Number) : []);
    const permisos = Array.isArray(e['permisos']) ? e['permisos'] : [];
    const todos = e['todos'] === true;
    const animal_ids = todos
      ? []
      : vista.animales.map((a) => a.mascota.id).filter((id) => ids.has(id));
    if (!todos && !animal_ids.length)
      fallo('Asigna al menos un animal o selecciona todo el centro.');
    return {
      todos,
      animal_ids,
      permisos: permisosRefugio.filter((p) => permisos.includes(p.clave)).map((p) => p.clave),
    };
  }

  private estadisticas(d: DatosDemo, u: Usuario, q: URLSearchParams): DatosEstadisticas {
    const [desde, hasta] = this.rango(q);
    const mascotas = d.mascotas.filter((m) => !m.eliminado_en && this.permiso(d, m, u));
    const porId = new Map(mascotas.map((m) => [m.id, m]));
    const registros: ActividadSanitaria[] = [];
    for (const r of d.historial)
      if (
        r.clase === 'consultas' &&
        !r['eliminado_en'] &&
        r.fecha &&
        r.fecha >= desde &&
        r.fecha <= hasta &&
        porId.has(r.mascota_id)
      ) {
        registros.push({ mascota_id: r.mascota_id, tipo: 'consulta', fecha: r.fecha });
      }
    const tratamientos = new Map(d.tratamientos.map((t) => [t.id, t.mascota_id]));
    for (const r of d.resoluciones) {
      const m = porId.get(tratamientos.get(r.tratamiento_id) ?? 0);
      if (!m) continue;
      const dia = fechaLocalDe(new Date(r.fecha_hora_real ?? r.fecha_hora_programada));
      if (dia >= desde && dia <= hasta)
        registros.push({ mascota_id: m.id, tipo: 'dosis', fecha: dia });
    }
    return { cuidados: this.calendario(d, u, q, mascotas, false).eventos, registros };
  }

  private validarMascota(d: DatosDemo, e: Entrada, previa: MascotaApi): MascotaApi {
    const m = { ...previa };
    const campos = [
      'nombre',
      'especie_id',
      'otra_especie',
      'raza_id',
      'sexo',
      'anio_nacimiento',
      'mes_nacimiento',
      'dia_nacimiento',
      'peso_actual_kg',
      'esterilizacion',
      'microchip',
      'color_caracteristicas',
      'observaciones',
      'condiciones_cronicas',
      'clinica_habitual',
      'telefono_clinica',
    ];
    for (const c of campos) if (c in e) (m as unknown as Entrada)[c] = e[c] === '' ? null : e[c];
    m.nombre = requerido(m as unknown as Entrada, 'nombre');
    if (m.nombre.length > 30) fallo('El nombre no puede superar 30 caracteres.');
    const catalogos = catalogosDemo(d);
    m.especie_id = Number(m.especie_id);
    const especie = catalogos.especies.find((e) => e.id === m.especie_id);
    if (!especie) fallo('Selecciona una especie.');
    m.especie = especie;
    if (especie.codigo === 'otra' && !texto(m.otra_especie)) fallo('Indica la especie.');
    if (especie.codigo !== 'otra') m.otra_especie = null;
    if (!('raza_id' in e) && previa.especie_id !== m.especie_id) m.raza_id = null;
    if (m.raza_id != null) {
      const raza = catalogos.razas.find(
        (r) => r.id === Number(m.raza_id) && r.especie_id === m.especie_id,
      );
      if (!raza) fallo('La raza debe pertenecer a la especie seleccionada.');
      m.raza_id = raza.id;
      m.raza = raza.nombre;
    } else {
      m.raza_id = null;
      m.raza = null;
    }
    if (!['si', 'no', 'desconocido'].includes(m.esterilizacion))
      fallo('Selecciona un estado de esterilización válido.');
    if (m.sexo != null && !['macho', 'hembra', 'desconocido'].includes(m.sexo))
      fallo('Selecciona un sexo válido.');
    if (m.peso_actual_kg !== null) {
      const peso = Number(m.peso_actual_kg);
      if (!(peso > 0 && peso <= 9999))
        fallo('El peso debe ser mayor que cero y no superar 9999 kg.');
      m.peso_actual_kg = String(peso);
    }
    const anio = m.anio_nacimiento == null ? null : Number(m.anio_nacimiento);
    const mes = m.mes_nacimiento == null ? null : Number(m.mes_nacimiento);
    const dia = m.dia_nacimiento == null ? null : Number(m.dia_nacimiento);
    if (
      (anio !== null && (!Number.isInteger(anio) || anio < 1950 || anio > 9999)) ||
      (mes !== null && (anio === null || !Number.isInteger(mes) || mes < 1 || mes > 12)) ||
      (dia !== null && (mes === null || !Number.isInteger(dia) || dia < 1 || dia > 31))
    )
      fallo('La fecha de nacimiento no es válida.');
    if (anio !== null) {
      const nacimiento = fecha(
        `${anio}-${String(mes ?? 1).padStart(2, '0')}-${String(dia ?? 1).padStart(2, '0')}`,
      );
      if (nacimiento > fechaLocalDe(new Date()))
        fallo('El nacimiento no puede estar en el futuro.');
    }
    Object.assign(m, {
      anio_nacimiento: anio,
      mes_nacimiento: mes,
      dia_nacimiento: dia,
      precision_nacimiento:
        dia !== null
          ? 'exacta'
          : mes !== null
            ? 'mes_anio'
            : anio !== null
              ? 'anio'
              : 'desconocida',
    });
    for (const [campo, max] of Object.entries({
      microchip: 30,
      color_caracteristicas: 150,
      observaciones: 1000,
      condiciones_cronicas: 500,
      clinica_habitual: 150,
    })) {
      const valor = texto((m as unknown as Entrada)[campo]);
      if (valor.length > max) fallo('Comprueba la longitud de los campos de la ficha.');
      (m as unknown as Entrada)[campo] = valor || null;
    }
    m.telefono_clinica = telefono(m.telefono_clinica);
    return m;
  }

  private registrarPesoFicha(d: DatosDemo, m: MascotaApi, u: Usuario) {
    if (m.peso_actual_kg === null) return;
    const kg = Number(m.peso_actual_kg);
    if (!Number.isFinite(kg) || kg <= 0) return;
    const hoy = fechaLocalDe(new Date());
    d.historial.push({
      id: d.siguienteId++,
      mascota_id: m.id,
      clase: 'pesos',
      titulo: `${kg} kg`,
      fecha: hoy,
      creado_por_id: u.id,
      autor: u.nombre,
      puede_editar: true,
      peso_kg: kg,
      fecha_peso: hoy,
    });
  }

  private escribirHistorial(
    d: DatosDemo,
    u: Usuario,
    m: MascotaApi,
    p: string[],
    metodo: string,
    e: Entrada,
  ): RegistroSanitario | object {
    const metadatos: Record<string, [string, string]> = {
      consultas: ['fecha_consulta', 'motivo'],
      vacunas: ['fecha_administracion', 'nombre'],
      desparasitaciones: ['fecha_aplicacion', 'producto'],
      alergias: ['fecha_deteccion', 'alergeno'],
      pesos: ['fecha_peso', 'peso_kg'],
      otros: ['fecha_otro', 'comentario'],
      archivos: ['fecha_archivo', 'titulo_archivo'],
    };
    const meta = metadatos[p[3]];
    if (!meta) fallo('Tipo de historial no válido.');
    const previo = p[4]
      ? d.historial.find(
          (r) =>
            r.id === Number(p[4]) &&
            r.mascota_id === m.id &&
            r.clase === p[3] &&
            !r['eliminado_en'],
        )
      : undefined;
    if (p[4] && !previo) fallo('Registro no encontrado.', 404);
    const anterior = previo ? copiar(previo) : null;
    if (metodo === 'DELETE') {
      requerido(e, 'motivo_correccion');
      previo!['eliminado_en'] = ahora();
      this.auditar(
        d,
        u,
        m.id,
        p[3],
        previo!.id,
        'eliminar',
        anterior,
        previo,
        e['motivo_correccion'],
      );
      return {};
    }
    if (metodo === 'PATCH') requerido(e, 'motivo_correccion');
    let titulo = requerido(e, meta[1]);
    if (p[3] === 'pesos') {
      const kg = Number(titulo.replace(',', '.'));
      if (!Number.isFinite(kg) || kg <= 0 || kg > 200) fallo('Introduce un peso válido en kg.');
      e['peso_kg'] = kg;
      titulo = `${kg} kg`;
    }
    if (p[3] === 'otros' && titulo.length > 80) titulo = `${titulo.slice(0, 80)}…`;
    if (p[3] === 'archivos') {
      const url = texto(e['archivo_url']),
        nombre = texto(e['archivo_nombre']);
      if (!url.startsWith('data:') || !nombre) fallo('Adjunta un archivo.');
      const valido = validarArchivo(
        nombre,
        Math.floor(((url.length - url.indexOf(',') - 1) * 3) / 4),
        cabeceraDataUrl(url),
      );
      if ('error' in valido) fallo(valido.error);
      e['archivo_tipo'] = valido.mime;
      e['archivo_url'] = `data:${valido.mime};base64,${url.slice(url.indexOf(',') + 1)}`;
    }
    const f = e[meta[0]] ? fecha(e[meta[0]]) : null;
    if (p[3] !== 'alergias' && !f) fallo('La fecha es obligatoria.');
    if (f && f > fechaLocalDe(new Date()))
      fallo('Un registro realizado no puede tener fecha futura.');
    const proxima = e['proxima_dosis_fecha'] || e['proxima_aplicacion_fecha'];
    if (proxima && fecha(proxima) <= (f ?? ''))
      fallo('La próxima administración debe ser posterior.');
    if (p[5] === 'siguiente') {
      if (!['vacunas', 'desparasitaciones'].includes(p[3]) || previo!.prevision_atendida_en)
        fallo('Esta previsión ya está atendida o no admite administraciones.');
      previo!.prevision_atendida_en = ahora();
    }
    const r: RegistroSanitario = {
      ...e,
      id: metodo === 'PATCH' ? previo!.id : d.siguienteId++,
      mascota_id: m.id,
      clase: p[3],
      titulo,
      fecha: f,
      creado_por_id: metodo === 'PATCH' ? previo!.creado_por_id : u.id,
      autor: metodo === 'PATCH' ? previo!.autor : u.nombre,
      puede_editar: true,
      prevision_atendida_en: metodo === 'PATCH' ? previo?.prevision_atendida_en : null,
    };
    delete r['contrasena_actual'];
    delete r['motivo_correccion'];
    delete r['eliminado_en'];
    if (metodo === 'PATCH') Object.assign(previo!, r);
    else d.historial.push(r);
    if (metodo === 'POST' && f && ['vacunas', 'desparasitaciones'].includes(p[3])) {
      // Una nueva administración del mismo producto atiende la previsión anterior, aunque se haya añadido a mano.
      const mismo = (x: RegistroSanitario) =>
        x.titulo.trim().toLowerCase() === titulo.trim().toLowerCase();
      for (const x of d.historial)
        if (
          x !== r &&
          x.mascota_id === m.id &&
          x.clase === p[3] &&
          !x['eliminado_en'] &&
          !x.prevision_atendida_en &&
          mismo(x) &&
          (x.fecha ?? '') <= f
        )
          x.prevision_atendida_en = ahora();
    }
    if (p[3] === 'pesos') {
      const ultimo = d.historial
        .filter((x) => x.mascota_id === m.id && x.clase === 'pesos' && !x['eliminado_en'])
        .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '') || b.id - a.id)[0];
      if (ultimo === r) m.peso_actual_kg = String(r['peso_kg']);
    }
    this.auditar(
      d,
      u,
      m.id,
      p[3],
      r.id,
      metodo === 'PATCH' ? 'corregir' : 'crear',
      anterior,
      r,
      e['motivo_correccion'],
    );
    return r;
  }

  private escribirAgenda(
    d: DatosDemo,
    u: Usuario,
    m: MascotaApi,
    p: string[],
    metodo: string,
    e: Entrada,
    refugio = false,
  ): unknown {
    const tipo = p[3];
    if (tipo !== 'citas' && tipo !== 'tareas') fallo('Tipo de agenda no válido.');
    const a = p[4]
      ? d.agenda.find(
          (a) =>
            a.id === Number(p[4]) && a.mascota_id === m.id && a.tipo === tipo && !a['eliminado_en'],
        )
      : undefined;
    if (p[4] && !a) fallo('Evento no encontrado.', 404);
    const anterior = a ? copiar(a) : null;
    const propietario = refugio || this.permiso(d, m, u) === 'propietario';
    const pendientes = ['pendiente', 'programada'];
    if (metodo === 'DELETE') {
      if (!a || !propietario || !abiertos.includes(a.estado))
        fallo('Solo se puede eliminar un evento abierto.');
      requerido(e, 'motivo');
      a['eliminado_en'] = ahora();
    } else if (p[5] === 'resolver') {
      if (!a || !abiertos.includes(a.estado)) fallo('El evento ya está resuelto.');
      const estado = texto(e['estado']);
      if (!propietario) {
        if (tipo !== 'tareas' || !pendientes.includes(a.estado) || estado !== 'completada')
          fallo('Solo un propietario puede cerrar o reabrir el evento.', 403);
        a.estado = 'pendiente_confirmacion';
        a['realizado_por_ayudante_id'] = u.id;
        a['realizado_en'] = ahora();
        this.auditar(d, u, m.id, tipo, a.id, 'enviar_confirmacion', anterior, a);
        return a;
      }
      const estados =
        tipo === 'citas'
          ? ['realizada', 'cancelada']
          : a.estado === 'pendiente_confirmacion'
            ? ['completada', 'pendiente', 'cancelada']
            : ['completada', 'cancelada'];
      if (!estados.includes(estado)) fallo('Resultado no válido.');
      if (
        e['consulta_veterinaria_id'] &&
        !d.historial.some(
          (r) =>
            r.id === Number(e['consulta_veterinaria_id']) &&
            r.mascota_id === m.id &&
            r.clase === 'consultas' &&
            !r['eliminado_en'],
        )
      )
        fallo('La consulta debe pertenecer a esta mascota.');
      a.estado = estado;
      a['resuelto_en'] = estado === 'pendiente' ? null : ahora();
      a['consulta_veterinaria_id'] =
        tipo === 'citas' && estado === 'realizada' ? (e['consulta_veterinaria_id'] ?? null) : null;
      if (estado === 'completada') a['completado_por_id'] = u.id;
      if (estado === 'cancelada') a['cancelado_en'] = ahora();
      if (estado === 'pendiente') {
        delete a['realizado_por_ayudante_id'];
        delete a['realizado_en'];
      }
    } else {
      if (!propietario) fallo('Solo un propietario puede crear o editar eventos.', 403);
      if (a && !pendientes.includes(a.estado))
        fallo('No se puede editar un evento resuelto o pendiente de confirmación.');
      const campo = tipo === 'citas' ? 'fecha_hora_inicio' : 'fecha_hora_programada';
      const f = instante(requerido(e, campo));
      const responsable = Number(e['responsable_id']) || null;
      if (
        responsable &&
        responsable !== m.propietario_id &&
        !d.colaboradores.some(
          (c) =>
            c.mascota_id === m.id &&
            c.usuario_id === responsable &&
            !c.eliminado_en &&
            c.permisos?.includes('agenda'),
        )
      )
        fallo('La persona asignada debe tener permiso para marcar tareas como realizadas.');
      const nuevo: AgendaLocal = {
        titulo: requerido(e, 'titulo'),
        descripcion: texto(e['descripcion']),
        lugar: texto(e['lugar']),
        responsable_id: responsable,
        [campo]: f,
        id: a?.id ?? d.siguienteId++,
        mascota_id: m.id,
        tipo,
        estado: a?.estado ?? (tipo === 'citas' ? 'programada' : 'pendiente'),
      };
      if (a) Object.assign(a, nuevo);
      else d.agenda.push(nuevo);
      this.auditar(d, u, m.id, tipo, nuevo.id, a ? 'actualizar' : 'crear', anterior, nuevo);
      return nuevo;
    }
    this.auditar(
      d,
      u,
      m.id,
      tipo,
      a!.id,
      metodo === 'DELETE' ? 'eliminar' : 'resolver',
      anterior,
      a,
      e['motivo'],
    );
    return a;
  }

  private escribirTratamiento(
    d: DatosDemo,
    u: Usuario,
    m: MascotaApi,
    p: string[],
    metodo: string,
    e: Entrada,
  ): unknown {
    const t = p[3]
      ? d.tratamientos.find((t) => t.id === Number(p[3]) && t.mascota_id === m.id)
      : undefined;
    if (p[3] && !t) fallo('Tratamiento no encontrado.', 404);
    if (p[4] === 'stock') {
      if (!t || metodo !== 'POST' || t.estado !== 'en_curso' || !t.medicamento_id)
        fallo('El stock requiere un medicamento de catálogo y un tratamiento en curso.');
      const anterior = copiar(t.stock ?? null);
      const unidades = this.cantidad(e['unidades'] ?? 0, true);
      const aviso = e['aviso'] === true ? Number(e['dias_antelacion_aviso']) : null;
      if (
        aviso !== null &&
        (e['dias_antelacion_aviso'] == null || !Number.isInteger(aviso) || aviso < 0 || aviso > 365)
      )
        fallo('Indica una antelación de 0 a 365 días.');
      t.stock ??= {
        dias_antelacion_aviso: null,
        movimientos: [],
        resoluciones_incluidas_en_saldo: d.resoluciones
          .filter((r) => r.tratamiento_id === t.id)
          .map((r) => r.id),
      };
      t.stock.dias_antelacion_aviso = aviso;
      const saldoActual = anterior
        ? cantidadStock(t.stock.movimientos.reduce((s, a) => s + a.cantidad, 0))
        : 0;
      const delta = cantidadStock(unidades - saldoActual);
      if (!anterior || delta !== 0)
        t.stock.movimientos.push({
          id: d.siguienteId++,
          cantidad: anterior ? delta : unidades,
          fecha: ahora(),
          motivo: !anterior ? 'Stock inicial' : delta > 0 ? 'Reposición' : 'Ajuste de stock',
          autor: u.nombre,
        });
      this.auditar(d, u, m.id, 'stock', t.id, 'actualizar', anterior, t.stock);
      return this.presentarTratamiento(d, m, t);
    }
    if (p[4] === 'cerrar') {
      requerido(e, 'motivo');
      if (!['finalizado', 'cancelado'].includes(texto(e['estado']))) fallo('Estado no válido.');
      if (t!.estado !== 'en_curso') fallo('El tratamiento ya está cerrado.');
      t!.estado = texto(e['estado']);
      t!.version_actual.vigor_hasta_en = ahora();
      t!.versiones.find((v) => v.id === t!.version_actual.id)!.vigor_hasta_en =
        t!.version_actual.vigor_hasta_en;
      this.auditar(d, u, m.id, 'tratamientos', t!.id, 'cerrar', null, t, e['motivo']);
      return t;
    }
    if (p[4] === 'dosis') {
      const nueva = metodo === 'POST' && !p[5];
      if (!nueva && !(metodo === 'PATCH' && p[5]))
        fallo('Operación no disponible en la demostración.', 404);
      if (nueva && t!.estado !== 'en_curso') fallo('El tratamiento está cerrado.');
      const f = instante(requerido(e, 'fecha_hora_programada'));
      const version = Number(e['version_tratamiento_id']);
      const pauta = t!.versiones.find((v) => v.id === version);
      if (!pauta) fallo('La dosis no pertenece a una pauta vigente.');
      const dia = fechaLocalDe(new Date(f));
      const dosis = this.dosis(d, t!, new URLSearchParams({ desde: dia, hasta: dia })).find(
        (a) => a.fecha_hora_programada === f && a.version_tratamiento_id === version,
      );
      if (!dosis || (dosis.cancelado && !dosis.resolucion))
        fallo('La dosis no pertenece a una pauta vigente.');
      const anterior = d.resoluciones.find(
        (r) =>
          r.tratamiento_id === t!.id &&
          r.version_tratamiento_id === version &&
          r.fecha_hora_programada === f,
      );
      if (metodo === 'PATCH') {
        if (!anterior || anterior.id !== Number(p[5])) fallo('Resolución no encontrada.', 404);
        if (this.permiso(d, m, u) !== 'propietario' && anterior.registrado_por_id !== u.id)
          fallo('No tienes permiso para corregir esta dosis.', 403);
        requerido(e, 'motivo_correccion');
      } else if (anterior) fallo('La dosis ya está registrada.');
      if (!['administrada', 'omitida'].includes(texto(e['estado']))) fallo('Resultado no válido.');
      const real =
        e['estado'] === 'administrada' ? instante(requerido(e, 'fecha_hora_real')) : null;
      if (real && real > ahora()) fallo('La administración no puede estar en el futuro.');
      const cantidadReal = real ? texto(e['cantidad_real']) || dosis.cantidad : null;
      const unidadReal = real ? texto(e['unidad_real']) || dosis.unidad : null;
      const r = {
        id: anterior?.id ?? d.siguienteId++,
        tratamiento_id: t!.id,
        version_tratamiento_id: version,
        fecha_hora_programada: f,
        registrado_por_id: anterior?.registrado_por_id ?? u.id,
        estado: texto(e['estado']),
        fecha_hora_real: real,
        cantidad_real: cantidadReal,
        unidad_real: unidadReal,
        realizado_por_nombre: texto(e['realizado_por_nombre']) || null,
        realizado_por_usuario_id: e['realizado_por_nombre'] ? null : u.id,
        observaciones: texto(e['observaciones']) || null,
        motivo_omision: texto(e['motivo_omision']) || null,
      };
      if (t!.stock) {
        if (real && unidadReal !== dosis.unidad)
          fallo('Usa el mismo formato de unidades que el medicamento.');
        const movimientos = t!.stock.movimientos;
        const ajustesPrevios = cantidadStock(
          movimientos.filter((a) => a.resolucion_id === r.id).reduce((s, a) => s + a.cantidad, 0),
        );
        // El stock inicial es una foto real del saldo: las dosis previas no se vuelven a descontar.
        const anteriorAlInventario =
          t!.stock.resoluciones_incluidas_en_saldo?.includes(r.id) ?? false;
        const ajuste = anteriorAlInventario
          ? 0
          : cantidadStock((real ? -this.cantidad(cantidadReal, false) : 0) - ajustesPrevios);
        if (ajuste < 0) {
          const saldoActual = cantidadStock(movimientos.reduce((s, a) => s + a.cantidad, 0));
          if (saldoActual + ajuste < 0) {
            fallo('No hay stock suficiente para registrar esta dosis. Recarga el stock primero.');
          }
        }
        if (ajuste)
          movimientos.push({
            id: d.siguienteId++,
            cantidad: ajuste,
            fecha: ahora(),
            motivo: anterior ? 'Corrección de dosis' : 'Dosis administrada',
            autor: u.nombre,
            resolucion_id: r.id,
          });
      }
      this.auditar(
        d,
        u,
        m.id,
        'dosis',
        r.id,
        anterior ? 'corregir' : 'resolver',
        anterior ?? null,
        r,
        e['motivo_correccion'],
      );
      if (anterior) Object.assign(anterior, r);
      else d.resoluciones.push(r);
      return r;
    }
    if (t && t.estado !== 'en_curso') fallo('El tratamiento está cerrado.');
    if (t) requerido(e, 'motivo_cambio');
    const nombre = requerido(e, 'nombre');
    const inicio = fecha(requerido(e, 'fecha_inicio'));
    const fin = e['fecha_fin'] ? fecha(e['fecha_fin']) : null;
    if (fin && fin < inicio) fallo('La fecha final debe ser posterior al inicio.');
    const frecuencia = requerido(e, 'tipo_frecuencia');
    if (!['diaria', 'cada_horas', 'dias_semana', 'unica'].includes(frecuencia))
      fallo('Frecuencia no válida.');
    const horarios = Array.isArray(e['horarios'])
      ? [...new Set(e['horarios'].map(String))].sort()
      : [];
    if (
      frecuencia !== 'cada_horas' &&
      (!horarios.length || horarios.some((h) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(h)))
    )
      fallo('Añade al menos un horario válido.');
    if (frecuencia === 'unica' && (horarios.length !== 1 || fin !== inicio))
      fallo('Una dosis única necesita un horario y la misma fecha de inicio y fin.');
    const intervalo = Number(e['intervalo_horas']);
    const hora = texto(e['hora_inicio']);
    if (
      frecuencia === 'cada_horas' &&
      (!Number.isInteger(intervalo) ||
        intervalo < 1 ||
        intervalo > 720 ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))
    )
      fallo('Indica un intervalo de 1 a 720 horas y una hora inicial.');
    const dias = Array.isArray(e['dias_semana']) ? e['dias_semana'].map(Number) : [];
    if (
      frecuencia === 'dias_semana' &&
      (!dias.length || dias.some((n) => !Number.isInteger(n) || n < 1 || n > 7))
    )
      fallo('Selecciona los días de la semana.');
    const tipo = t?.tipo ?? texto(e['tipo']);
    if (!['medicamento', 'cuidado'].includes(tipo)) fallo('Tipo de tratamiento no válido.');
    const medicamentoId =
      tipo === 'medicamento' ? Number(e['medicamento_id'] ?? t?.medicamento_id) : 0;
    const medicamento = catalogosDemo(d).medicamentos.find((x) => x.id === medicamentoId);
    if (tipo === 'medicamento' && !medicamento) fallo('Selecciona un medicamento del catálogo.');
    if (t?.stock && t.medicamento_id !== medicamentoId)
      fallo('No cambies de medicamento en un tratamiento con stock. Crea otro tratamiento.');
    const v: VersionTratamiento = {
      id: d.siguienteId++,
      numero_version: (t?.version_actual.numero_version ?? 0) + 1,
      indicaciones: requerido(e, 'indicaciones'),
      cantidad:
        tipo === 'medicamento'
          ? String(this.cantidad(e['cantidad'], false))
          : e['cantidad']
            ? texto(e['cantidad'])
            : null,
      unidad: medicamento?.formato ?? (texto(e['unidad']) || null),
      fecha_inicio: inicio,
      fecha_fin: frecuencia === 'unica' ? inicio : fin,
      tipo_frecuencia: frecuencia,
      horarios: frecuencia === 'cada_horas' ? null : horarios,
      dias_semana: frecuencia === 'dias_semana' ? [...new Set(dias)] : null,
      intervalo_horas: frecuencia === 'cada_horas' ? intervalo : null,
      ancla_en: frecuencia === 'cada_horas' ? horaLocal(inicio, hora) : null,
      hora_inicio: frecuencia === 'cada_horas' ? hora : null,
      vigor_desde_en: t ? ahora() : horaLocal(inicio, '00:00'),
      vigor_hasta_en: null,
      prescriptor: texto(e['prescriptor']) || null,
      observaciones: texto(e['observaciones']) || null,
      motivo_cambio: texto(e['motivo_cambio']) || null,
    };
    if (t) {
      t.versiones.find((a) => a.id === t.version_actual.id)!.vigor_hasta_en = v.vigor_desde_en;
      t.version_actual = v;
      t.versiones.push(v);
      t.nombre = nombre;
      t.medicamento_id = medicamento?.id ?? null;
      this.auditar(d, u, m.id, 'tratamientos', t.id, 'cambiar_pauta', null, v, e['motivo_cambio']);
      return this.presentarTratamiento(d, m, t);
    }
    const nuevo: Tratamiento = {
      id: d.siguienteId++,
      mascota_id: m.id,
      nombre,
      tipo,
      estado: 'en_curso',
      creado_por_id: u.id,
      version_actual: v,
      versiones: [v],
      medicamento_id: medicamento?.id ?? null,
    };
    d.tratamientos.push(nuevo);
    return this.presentarTratamiento(d, m, nuevo);
  }

  private cantidad(valor: unknown, admiteCero: boolean) {
    const n = Number(valor);
    if (
      !Number.isFinite(n) ||
      n > 999999 ||
      cantidadStock(n) !== n ||
      (admiteCero ? n < 0 : n <= 0)
    )
      fallo('Introduce una cantidad válida de hasta tres decimales.');
    return n;
  }

  private resumenStock(t: Tratamiento, m: MascotaApi): ResumenStock | undefined {
    if (!t.stock) return undefined;
    const unidades_disponibles = cantidadStock(
      t.stock.movimientos.reduce((suma, a) => suma + a.cantidad, 0),
    );
    const v = t.version_actual;
    const hoy = fechaLocalDe(new Date());
    const desde = v.fecha_inicio > hoy ? v.fecha_inicio : hoy;
    const cantidad = Number(v.cantidad);
    const tomasDia =
      v.tipo_frecuencia === 'cada_horas'
        ? 24 / Number(v.intervalo_horas)
        : (v.horarios?.length ?? 0) *
          (v.tipo_frecuencia === 'dias_semana' ? (v.dias_semana?.length ?? 0) / 7 : 1);
    let fecha_agotamiento_estimada: string | null = null;
    if (t.estado === 'en_curso' && cantidad > 0 && (!v.fecha_fin || v.fecha_fin >= desde)) {
      const dias =
        v.tipo_frecuencia === 'unica'
          ? unidades_disponibles < cantidad
            ? 0
            : Infinity
          : Math.floor(Math.max(0, unidades_disponibles) / (cantidad * tomasDia));
      if (Number.isFinite(dias) && dias <= 3660) {
        const estimacion = sumarDias(desde, dias);
        if (!v.fecha_fin || estimacion <= v.fecha_fin) fecha_agotamiento_estimada = estimacion;
      }
    }
    const fecha_aviso =
      fecha_agotamiento_estimada && t.stock.dias_antelacion_aviso !== null
        ? sumarDias(fecha_agotamiento_estimada, -t.stock.dias_antelacion_aviso)
        : null;
    return {
      unidades_disponibles,
      fecha_agotamiento_estimada,
      fecha_aviso,
      alerta: Boolean(fecha_aviso && fecha_aviso <= hoy),
    };
  }

  private presentarTratamiento(d: DatosDemo, m: MascotaApi, t: Tratamiento): Tratamiento {
    const administradas = d.resoluciones.filter(
      (r) => r.tratamiento_id === t.id && r.estado === 'administrada' && r.fecha_hora_real,
    );
    const ultima_toma_en = administradas.reduce<string | null>(
      (ultima, r) => (!ultima || r.fecha_hora_real! > ultima ? r.fecha_hora_real : ultima),
      null,
    );
    let dosis_atrasadas_cantidad = 0;
    let dosis_atrasadas_desde: string | null = null;
    if (t.estado === 'en_curso' && t.versiones.length) {
      const hoy = fechaLocalDe(new Date());
      const limite = sumarDias(hoy, -365);
      const minInicio = t.versiones.reduce(
        (min, v) => (v.fecha_inicio < min ? v.fecha_inicio : min),
        t.versiones[0].fecha_inicio,
      );
      const desde = minInicio < limite ? limite : minInicio > hoy ? hoy : minInicio;
      const atrasadas = this.dosis(d, t, new URLSearchParams({ desde, hasta: hoy }))
        .filter((x) => x.estado === 'atrasada')
        .sort((a, b) => a.fecha_hora_programada.localeCompare(b.fecha_hora_programada));
      if (t.tipo === 'cuidado') {
        dosis_atrasadas_cantidad = atrasadas.length ? 1 : 0;
        dosis_atrasadas_desde = atrasadas.at(-1)?.fecha_hora_programada ?? null;
      } else {
        dosis_atrasadas_cantidad = atrasadas.length;
        dosis_atrasadas_desde = atrasadas[0]?.fecha_hora_programada ?? null;
      }
    }
    return {
      ...t,
      medicamento: catalogosDemo(d).medicamentos.find((x) => x.id === t.medicamento_id) ?? null,
      ultima_toma_en,
      dosis_atrasadas_cantidad,
      dosis_atrasadas_desde,
      resumen_stock: this.resumenStock(t, m),
    };
  }

  private rango(q: URLSearchParams): [string, string] {
    const desde = fecha(q.get('desde') ?? fechaLocal());
    const hasta = fecha(q.get('hasta') ?? desde);
    if (hasta < desde || Date.parse(hasta) - Date.parse(desde) > 366 * 86400000)
      fallo('Selecciona un intervalo de hasta 366 días y con fin posterior al inicio.');
    return [desde, hasta];
  }
  private dosis(d: DatosDemo, t: Tratamiento, q: URLSearchParams): Dosis[] {
    const [desde, hasta] = this.rango(q);
    const resultado: Dosis[] = [];
    const resoluciones = new Map(
      d.resoluciones
        .filter((r) => r.tratamiento_id === t.id)
        .map((r) => [`${r.version_tratamiento_id}:${r.fecha_hora_programada}`, r]),
    );
    for (const v of t.versiones) {
      const principio = desde > v.fecha_inicio ? desde : v.fecha_inicio;
      const final = v.fecha_fin && v.fecha_fin < hasta ? v.fecha_fin : hasta;
      const instantes: string[] = [];
      if (v.tipo_frecuencia === 'cada_horas') {
        const paso = Number(v.intervalo_horas) * 3600000;
        const ancla = Date.parse(v.ancla_en!);
        const inicio = Date.parse(horaLocal(principio, '00:00'));
        if (paso > 0 && Number.isFinite(ancla))
          for (
            let n = ancla + Math.max(0, Math.ceil((inicio - ancla) / paso)) * paso;
            fechaLocalDe(new Date(n)) <= final && instantes.length < 10000;
            n += paso
          )
            instantes.push(new Date(n).toISOString());
      } else {
        for (let dia = principio; dia <= final;) {
          const n = new Date(`${dia}T12:00:00Z`);
          const semana = n.getUTCDay() || 7;
          if (v.tipo_frecuencia !== 'dias_semana' || v.dias_semana?.includes(semana))
            for (const hora of v.horarios ?? []) instantes.push(horaLocal(dia, hora));
          n.setUTCDate(n.getUTCDate() + 1);
          dia = n.toISOString().slice(0, 10);
        }
      }
      for (const f of instantes) {
        if (f < v.vigor_desde_en) continue;
        const resolucion = resoluciones.get(`${v.id}:${f}`) ?? null;
        const fueraDeVigencia = !!v.vigor_hasta_en && f >= v.vigor_hasta_en;
        if (fueraDeVigencia && !resolucion) continue;
        const cerrado = t.estado !== 'en_curso';
        resultado.push({
          tratamiento_id: t.id,
          version_tratamiento_id: v.id,
          dosis_clave: `${t.id}:${v.id}:${f}`,
          fecha_hora_programada: f,
          estado:
            resolucion?.estado ??
            (cerrado ? 'sin_registrar_al_cierre' : f < ahora() ? 'atrasada' : 'pendiente'),
          nombre: t.nombre,
          cantidad: v.cantidad,
          unidad: v.unidad,
          resolucion,
          cancelado: fueraDeVigencia || (cerrado && !resolucion),
        });
      }
    }
    return resultado.sort((a, b) => a.fecha_hora_programada.localeCompare(b.fecha_hora_programada));
  }
  private calendario(
    d: DatosDemo,
    u: Usuario,
    q: URLSearchParams,
    filtro?: MascotaApi[],
    limitar = true,
  ): { eventos: Evento[]; limitado: boolean } {
    const [desde, hasta] = this.rango(q);
    const eventos: Evento[] = [];
    const consultaDosis =
      q.get('incluir_atrasados') === '1'
        ? new URLSearchParams({ desde: sumarDias(hasta, -366), hasta })
        : q;
    const mascotas = (
      filtro ?? d.mascotas.filter((m) => !m.eliminado_en && this.permiso(d, m, u))
    ).filter((m) => !q.get('mascota_id') || m.id === Number(q.get('mascota_id')));
    for (const m of mascotas) {
      const permisos = filtro ? [] : this.capacidades(d, m, u);
      const propietario = !filtro && this.permiso(d, m, u) === 'propietario';
      for (const a of d.agenda.filter((a) => a.mascota_id === m.id && !a['eliminado_en'])) {
        const f = String(a.fecha_hora_inicio ?? a.fecha_hora_programada);
        const abierto = abiertos.includes(a.estado);
        const responsable = d.cuentas.find((c) => c.usuario.id === a['responsable_id'])?.usuario
          .nombre;
        eventos.push({
          clave: `${a.tipo}:${a.id}`,
          id: a.id,
          mascota_id: m.id,
          mascota_nombre: m.nombre,
          titulo: a.titulo,
          tipo: a.tipo === 'citas' ? 'cita' : 'tarea',
          fecha: fechaLocalDe(new Date(f)),
          instante: f,
          estado:
            ['pendiente', 'programada'].includes(a.estado) && f < ahora() ? 'atrasada' : a.estado,
          puede_editar: propietario && abierto,
          puede_resolver:
            abierto &&
            (propietario ||
              (a.tipo === 'tareas' && a.estado === 'pendiente' && permisos.includes('agenda'))),
          datos: { ...a, responsable_nombre: responsable },
        });
      }
      for (const r of d.historial.filter(
        (r) =>
          r.mascota_id === m.id &&
          !r['eliminado_en'] &&
          !r.prevision_atendida_en &&
          ['vacunas', 'desparasitaciones'].includes(r.clase),
      )) {
        const f = texto(r['proxima_dosis_fecha'] || r['proxima_aplicacion_fecha']);
        if (!f) continue;
        eventos.push({
          clave: `${r.clase}:${r.id}`,
          id: r.id,
          mascota_id: m.id,
          mascota_nombre: m.nombre,
          titulo: r.titulo,
          tipo: r.clase === 'vacunas' ? 'vacuna' : 'desparasitacion',
          fecha: f,
          instante: null,
          estado: f < fechaLocalDe(new Date()) ? 'atrasada' : 'pendiente',
          puede_editar: false,
          puede_resolver: permisos.includes('historial'),
          datos: r,
        });
      }
      for (const t of d.tratamientos.filter((t) => t.mascota_id === m.id)) {
        if (!q.get('tipo') || q.get('tipo') === 'dosis')
          for (const dosis of this.dosis(d, t, consultaDosis))
            eventos.push({
              clave: dosis.dosis_clave,
              id: t.id,
              mascota_id: m.id,
              mascota_nombre: m.nombre,
              titulo: t.nombre,
              tipo: 'dosis',
              fecha: fechaLocalDe(new Date(dosis.fecha_hora_programada)),
              instante: dosis.fecha_hora_programada,
              estado: dosis.estado,
              puede_editar: false,
              puede_resolver: permisos.includes('dosis') && !dosis.cancelado && !dosis.resolucion,
              datos: { ...dosis },
            });
        const resumen = this.resumenStock(t, m);
        if (resumen?.fecha_aviso)
          eventos.push({
            clave: `stock:${t.id}`,
            id: t.id,
            mascota_id: m.id,
            mascota_nombre: m.nombre,
            titulo: t.nombre,
            tipo: 'reposicion_stock',
            fecha: resumen.fecha_aviso,
            instante: null,
            estado: resumen.alerta ? 'atrasada' : 'pendiente',
            puede_editar: false,
            puede_resolver: permisos.includes('tratamientos'),
            datos: { ...resumen },
          });
      }
    }
    const filtrados = eventos
      .filter(
        (e) =>
          (!q.get('tipo') || q.get('tipo') === e.tipo) &&
          e.fecha <= hasta &&
          (e.fecha >= desde || (q.get('incluir_atrasados') === '1' && abiertos.includes(e.estado))),
      )
      .sort((a, b) => (a.instante ?? a.fecha).localeCompare(b.instante ?? b.fecha));
    return {
      eventos: limitar ? filtrados.slice(0, 1000) : filtrados,
      limitado: limitar && filtrados.length > 1000,
    };
  }

  exportarDatos(): string {
    const d = this.leer();
    const u = this.usuario(d);
    const ids =
      u.espacio === 'refugio'
        ? []
        : d.mascotas
            .filter((m) => (!m.eliminado_en || m.propietario_id === u.id) && this.permiso(d, m, u))
            .map((m) => m.id);
    const refugio = this.accesoRefugio(d, u).animales;
    const idsRefugio = new Set(refugio.map((a) => a.mascota.id));
    const tratamientosRefugio = d.tratamientos.filter((t) => idsRefugio.has(t.mascota_id));
    const idsTratamientosRefugio = new Set(tratamientosRefugio.map((t) => t.id));
    const datos =
      u.espacio === 'refugio'
        ? {
            refugio: {
              animales: refugio,
              historial: d.historial.filter((r) => idsRefugio.has(r.mascota_id)),
              tratamientos: tratamientosRefugio,
              agenda: d.agenda.filter((e) => idsRefugio.has(e.mascota_id)),
              resoluciones: d.resoluciones.filter((r) =>
                idsTratamientosRefugio.has(r.tratamiento_id),
              ),
              documentos: (d.refugio.documentos ?? []).filter((r) => idsRefugio.has(r.mascota.id)),
            },
          }
        : {
            mascotas: d.mascotas.filter((m) => ids.includes(m.id)),
            historial: d.historial.filter((r) => ids.includes(r.mascota_id)),
            tratamientos: d.tratamientos.filter((t) => ids.includes(t.mascota_id)),
            agenda: d.agenda.filter((a) => ids.includes(a.mascota_id)),
            resoluciones: d.resoluciones.filter((r) =>
              d.tratamientos.some((t) => t.id === r.tratamiento_id && ids.includes(t.mascota_id)),
            ),
            auditoria: d.auditoria.filter(
              (a) =>
                ids.includes(a.mascota_id) &&
                d.mascotas.some(
                  (m) => m.id === a.mascota_id && this.permiso(d, m, u) === 'propietario',
                ),
            ),
          };
    return JSON.stringify(
      {
        formato: 'petcare-demo-exportacion',
        version: 1,
        exportado_en: ahora(),
        usuario: this.presentarUsuario(u),
        ...datos,
      },
      null,
      2,
    );
  }
  restablecer(): void {
    if (this.usuario(this.leer()).id !== 1)
      fallo('Solo la cuenta gestora puede restablecer la demostración.', 403);
    this.guardar(crearDatosDemo());
    this.cerrar();
  }
}
