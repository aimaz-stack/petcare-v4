import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { EstadoApi, ServicioApi } from './servicio-api';
import { Especie, MascotaApi, Usuario } from '../../shared/models/api';
import { Medicamento, Raza } from '../../shared/models/catalogos';

@Injectable({ providedIn: 'root' })
export class ServicioAplicacion {
  readonly api = inject(ServicioApi);
  private readonly router = inject(Router);
  readonly usuario = signal<Usuario | null>(null);
  readonly espacio = computed(() => this.usuario()?.espacio ?? 'personal');
  readonly mascotas = signal<MascotaApi[]>([]);
  readonly especies = signal<Especie[]>([]);
  readonly razas = signal<Raza[]>([]);
  readonly medicamentos = signal<Medicamento[]>([]);
  readonly estado = signal<'cargando' | 'disponible' | 'pendiente' | 'sin_conexion'>('cargando');
  readonly conectado = computed(() => this.estado() === 'disponible' && this.usuario() !== null);
  readonly mascotaSeleccionada = signal(0);
  readonly filtroHistorial = signal('');
  readonly tratamientoActivo = signal<{
    id: number;
    nombre: string;
    puedeEditar: boolean;
    puedeRegistrar: boolean;
    tieneAtrasadas: boolean;
    enCurso: boolean;
  } | null>(null);
  readonly accionTratamiento = signal<{
    accion: 'atras' | 'pauta' | 'cerrar' | 'administrar' | 'dosis';
    seq: number;
  } | null>(null);
  readonly emergenciaActiva = signal<{
    mascotaId: number;
    refugio: boolean;
    presentacion: boolean;
  } | null>(null);
  readonly accionEmergencia = signal<{
    accion: 'atras' | 'ficha' | 'presentacion' | 'imprimir';
    seq: number;
  } | null>(null);
  readonly historialEditando = signal(false);
  readonly accionHistorial = signal<{
    accion: 'filtro' | 'atras';
    filtro?: string;
    seq: number;
  } | null>(null);
  readonly mascota = computed(
    () => this.mascotas().find((m) => m.id === this.mascotaSeleccionada()) ?? null,
  );
  private inicializacion: Promise<void> | null = null;

  inicializar(): Promise<void> {
    return (this.inicializacion ??= this.cargar());
  }
  async reintentar(): Promise<void> {
    this.inicializacion = null;
    await this.inicializar();
  }
  private async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      const estado = await this.api.get<EstadoApi>('estado');
      if (!estado.base_de_datos_habilitada) {
        this.estado.set('pendiente');
        this.limpiar();
        return;
      }
      this.estado.set('disponible');
      try {
        const usuario = await this.api.get<Usuario>('yo');
        this.usuario.set(usuario);
        await this.recargarMascotas();
      } catch (e) {
        this.limpiar();
        if (!(e instanceof HttpErrorResponse && e.status === 401)) throw e;
      }
    } catch {
      this.estado.set('sin_conexion');
      this.limpiar();
    }
  }
  async recargarMascotas(): Promise<void> {
    if (!this.conectado()) return;
    const mascotasVisibles =
      this.espacio() === 'personal' ? this.api.get<MascotaApi[]>('mascotas') : Promise.resolve([]);
    const [mascotas] = await Promise.all([mascotasVisibles, this.recargarCatalogos()]);
    this.mascotas.set(mascotas);
    if (!mascotas.some((m) => m.id === this.mascotaSeleccionada()))
      this.mascotaSeleccionada.set(mascotas[0]?.id ?? 0);
  }
  async recargarCatalogos() {
    const [especies, razas, medicamentos] = await Promise.all([
      this.api.get<Especie[]>('especies'),
      this.api.get<Raza[]>('razas'),
      this.api.get<Medicamento[]>('medicamentos'),
    ]);
    this.especies.set(especies);
    this.razas.set(razas);
    this.medicamentos.set(medicamentos);
  }
  async sesion(usuario: Usuario): Promise<void> {
    this.usuario.set(usuario);
    this.estado.set('disponible');
    this.api.reiniciarCsrf();
    await this.recargarMascotas();
  }
  async salir(): Promise<void> {
    try {
      await this.api.enviar('POST', 'cierre-sesion');
    } catch (e) {
      if (!(e instanceof HttpErrorResponse && e.status === 401)) throw e;
    }
    this.limpiar();
    this.api.reiniciarCsrf();
    await this.router.navigate(['/acceso']);
  }
  limpiar(): void {
    this.usuario.set(null);
    this.mascotas.set([]);
    this.especies.set([]);
    this.razas.set([]);
    this.medicamentos.set([]);
    this.mascotaSeleccionada.set(0);
  }
}
