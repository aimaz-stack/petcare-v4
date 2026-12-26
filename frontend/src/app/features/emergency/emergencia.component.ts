import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { FilaGrafico, GraficoComponent } from '../../shared/components/grafico.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { NavegacionMascotaComponent } from '../../shared/components/navegacion-mascota.component';
import {
  ContactoEmergencia,
  MascotaApi,
  RegistroSanitario,
  Tratamiento,
  fechaLocal,
} from '../../shared/models/api';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { AnimalRefugio } from '../../shared/models/refugio';

type Datos<T> = T[] | 'error' | null;
const prioridad: Record<string, number> = { grave: 3, moderada: 2, leve: 1 };

@Component({
  imports: [
    EstadoPaginaComponent,
    GraficoComponent,
    NavegacionMascotaComponent,
    RouterLink,
    FechaLocalizadaPipe,
    TraducirPipe,
  ],
  templateUrl: './emergencia.component.html',
  styles: `
    .aviso-urgencia {
      border-left: 4px solid #a84235;
      background: #fff1ed;
      color: #732720;
      margin-bottom: 20px;
    }
    .aviso-urgencia p {
      color: inherit;
      margin: 0;
    }
    .texto-emergencia-rojo {
      color: var(--color-emergencia, #c0392b);
    }
    .dosis-atrasada-emergencia {
      color: var(--color-emergencia, #c0392b);
      font-weight: 700;
    }
    @media (max-width: 767px) {
      .acciones-emergencia-escritorio {
        display: none;
      }
    }
    .identificacion {
      margin-bottom: 18px;
    }
    .datos-emergencia {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
      gap: 16px;
    }
    section {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .registros {
      padding: 0;
      margin: 0;
      list-style: none;
    }
    .registros > li,
    .antecedente {
      border-top: 1px solid var(--borde);
      padding-top: 12px;
      margin-top: 12px;
    }
    .registros h3,
    .antecedente h3 {
      margin-bottom: 6px;
    }
    .registros p,
    .antecedente p {
      margin: 4px 0 0;
    }
    .gravedad {
      color: #842d25;
    }
    .foto-clinica {
      float: right;
      width: clamp(56px, 12vw, 100px);
      aspect-ratio: 1;
      object-fit: contain;
      border-radius: 12px;
      margin: 0 0 12px 12px;
    }
    .impresion-clinica {
      display: none;
    }
  `,
})
export class EmergenciaComponent extends PaginaApi implements OnInit, OnDestroy {
  private readonly ruta = inject(ActivatedRoute);
  private readonly destruccion = inject(DestroyRef);
  private readonly location = inject(Location);
  private ultimaAccionSeq = 0;
  readonly refugio = Boolean(this.ruta.snapshot.data['refugio']);
  private readonly animalRefugio = signal<MascotaApi | null>(null);
  readonly mascota = computed(() => (this.refugio ? this.animalRefugio() : this.app.mascota()));
  constructor() {
    super();
    effect(() => {
      const m = this.mascota();
      this.app.emergenciaActiva.set(
        m
          ? {
              mascotaId: m.id,
              refugio: this.refugio,
              presentacion: this.presentacion(),
            }
          : null,
      );
    });
    effect(() => {
      const cmd = this.app.accionEmergencia();
      const actual = this.mascota();
      if (!cmd || cmd.seq === this.ultimaAccionSeq) return;
      this.ultimaAccionSeq = cmd.seq;
      if (cmd.accion === 'atras') {
        if (window.history.length > 1) {
          this.location.back();
        } else {
          void this.router.navigate(
            this.refugio ? ['/refugio'] : actual ? ['/mascotas', actual.id] : ['/mascotas'],
          );
        }
      } else if (cmd.accion === 'ficha' && actual) {
        void this.router.navigate(
          this.refugio ? ['/refugio'] : ['/mascotas', actual.id],
          this.refugio ? { queryParams: { animal: actual.id } } : undefined,
        );
      } else if (cmd.accion === 'presentacion' && actual) {
        void this.router.navigate(['/mascotas', actual.id, 'emergencia']);
      } else if (cmd.accion === 'imprimir') {
        this.imprimir();
      }
    });
  }
  ngOnDestroy() {
    this.app.emergenciaActiva.set(null);
  }
  readonly mascotaConsultada = signal(0);
  readonly historial = signal<Datos<RegistroSanitario>>(null);
  readonly tratamientos = signal<Datos<Tratamiento>>(null);
  readonly tieneTratamientos = computed(() => {
    const t = this.tratamientos();
    return Array.isArray(t) && t.length > 0;
  });
  readonly contactos = signal<Datos<ContactoEmergencia>>(null);
  readonly presentacion = signal(false);
  readonly falloParcial = computed(
    () =>
      this.historial() === 'error' ||
      this.tratamientos() === 'error' ||
      this.contactos() === 'error',
  );
  readonly alergias = computed(() => {
    const registros = this.historial();
    return Array.isArray(registros)
      ? registros
          .filter((r) => r.clase === 'alergias')
          .sort((a, b) => this.prioridad(b) - this.prioridad(a))
      : [];
  });
  readonly ultimaConsulta = computed(() => this.ultimoRegistro('consultas'));
  readonly pesos = computed(() => {
    const registros = this.historial();
    return Array.isArray(registros)
      ? registros
          .filter((r) => r.clase === 'pesos')
          .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? '') || a.id - b.id)
      : [];
  });
  readonly graficoPesos = computed<FilaGrafico[]>(() =>
    this.pesos().map((r) => ({
      etiqueta: r.fecha || '',
      valores: [Number(r['peso_kg'] ?? parseFloat(r.titulo)) || 0],
    })),
  );
  readonly vacunasRecientes = computed(() => this.ultimosPorProducto('vacunas'));
  readonly desparasitacionesRecientes = computed(() =>
    this.ultimosPorProducto('desparasitaciones'),
  );
  readonly ultimaVacuna = computed(() => this.vacunasRecientes()[0]);
  readonly ultimaDesparasitacion = computed(() => this.desparasitacionesRecientes()[0]);
  readonly listaTratamientos = computed(() => {
    const ts = this.tratamientos();
    return Array.isArray(ts) ? ts : [];
  });
  readonly listaContactos = computed(() => {
    const cs = this.contactos();
    return Array.isArray(cs) ? cs : [];
  });

  ngOnInit() {
    combineLatest([this.ruta.paramMap, this.ruta.queryParamMap])
      .pipe(takeUntilDestroyed(this.destruccion))
      .subscribe(([ruta, parametros]) => {
        this.presentacion.set(ruta.has('id'));
        const id = ruta.get('id') ?? parametros.get('mascota');
        if (this.refugio) {
          this.cargar();
          return;
        }
        if (id !== null) {
          const mascota = this.app.mascotas().find((m) => String(m.id) === id);
          this.app.mascotaSeleccionada.set(mascota?.id ?? 0);
        }
        if (this.app.mascota()?.id !== this.mascotaConsultada()) this.cargar();
      });
  }

  seleccionar(id: number) {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { mascota: id },
      replaceUrl: true,
    });
  }

  cargar() {
    const id = this.refugio
      ? Number(this.ruta.snapshot.paramMap.get('id'))
      : (this.app.mascota()?.id ?? 0);
    if (this.ocupado()) return;
    this.mascotaConsultada.set(id);
    this.animalRefugio.set(null);
    this.historial.set(null);
    this.tratamientos.set(null);
    this.contactos.set(null);
    if (!id) return;
    const base = this.refugio ? `refugio/animales/${id}` : `mascotas/${id}`;
    void this.ejecutar(async () => {
      if (this.refugio) this.animalRefugio.set((await this.api.get<AnimalRefugio>(base)).mascota);
      const hoy = fechaLocal();
      await Promise.all([
        this.leer(this.api.get<RegistroSanitario[]>(`${base}/historial`), (datos) =>
          this.historial.set(datos),
        ),
        this.leer(this.api.get<Tratamiento[]>(`${base}/tratamientos`), (datos) =>
          this.tratamientos.set(
            datos === 'error'
              ? datos
              : datos.filter(
                  (t) =>
                    t.estado === 'en_curso' &&
                    (!t.version_actual.fecha_inicio || t.version_actual.fecha_inicio <= hoy) &&
                    (!t.version_actual.fecha_fin || t.version_actual.fecha_fin >= hoy),
                ),
          ),
        ),
        this.leer(this.api.get<ContactoEmergencia[]>(`${base}/contactos-emergencia`), (datos) =>
          this.contactos.set(datos),
        ),
      ]);
    }).then(() => {
      const actual = this.refugio
        ? Number(this.ruta.snapshot.paramMap.get('id'))
        : (this.app.mascota()?.id ?? 0);
      if (!this.destruccion.destroyed && actual !== id) this.cargar();
    });
  }

  imprimir() {
    window.print();
  }
  edad(m: MascotaApi) {
    if (!m.anio_nacimiento) return null;
    const hoy = new Date();
    const meses = Math.max(
      0,
      (hoy.getFullYear() - m.anio_nacimiento) * 12 +
        (m.mes_nacimiento ? hoy.getMonth() + 1 - m.mes_nacimiento : 0) -
        (m.dia_nacimiento && hoy.getDate() < m.dia_nacimiento ? 1 : 0),
    );
    return {
      cantidad: meses >= 12 || !m.mes_nacimiento ? Math.floor(meses / 12) : meses,
      unidad: meses >= 12 || !m.mes_nacimiento ? 'años' : 'meses',
      aproximada: m.precision_nacimiento !== 'exacta',
    };
  }

  private async leer<T>(peticion: Promise<T[]>, guardar: (datos: T[] | 'error') => void) {
    let datos: T[] | 'error';
    try {
      datos = await peticion;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) throw error;
      datos = 'error';
    }
    guardar(datos);
  }

  texto(registro: RegistroSanitario, campo: string): string {
    const valor = registro[campo];
    return typeof valor === 'string' ? valor.trim() : '';
  }

  private prioridad(registro: RegistroSanitario): number {
    return prioridad[this.texto(registro, 'gravedad')] ?? 0;
  }

  private ultimoRegistro(clase: string): RegistroSanitario | undefined {
    const registros = this.historial();
    return Array.isArray(registros)
      ? registros.reduce<RegistroSanitario | undefined>(
          (ultimo, r) =>
            r.clase === clase && r.fecha && (!ultimo?.fecha || r.fecha > ultimo.fecha) ? r : ultimo,
          undefined,
        )
      : undefined;
  }
  private ultimosPorProducto(clase: string) {
    const rs = this.historial();
    if (!Array.isArray(rs)) return [];
    const titulos = new Set<string>();
    return rs
      .filter((r) => r.clase === clase && r.fecha)
      .sort((a, b) => b.fecha!.localeCompare(a.fecha!))
      .filter((r) => {
        const titulo = r.titulo.trim().toLowerCase();
        if (titulos.has(titulo)) return false;
        titulos.add(titulo);
        return true;
      })
      .slice(0, 4);
  }
}
