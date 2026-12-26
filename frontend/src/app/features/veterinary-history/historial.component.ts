import { Location } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { FilaGrafico, GraficoComponent } from '../../shared/components/grafico.component';
import { NavegacionMascotaComponent } from '../../shared/components/navegacion-mascota.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import {
  DatosFormulario,
  fechaLocal,
  formularioDe,
  RegistroSanitario,
} from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { camposHistorial, tiposHistorial } from './campos-historial';
import { puedeCuidar } from '../../shared/models/permisos';
@Component({
  imports: [
    FormularioCamposComponent,
    EstadoPaginaComponent,
    GraficoComponent,
    NavegacionMascotaComponent,
    TraducirPipe,
  ],
  styles: `
    .selector-nuevo-registro {
      position: fixed;
      right: 16px;
      bottom: calc(76px + env(safe-area-inset-bottom));
      z-index: 45;
    }
    .fab-anadir {
      width: 54px;
      height: 54px;
      min-height: 54px;
      padding: 0;
      border-radius: 999px;
      font-size: 28px;
      font-weight: 500;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 22px rgba(25, 42, 35, 0.24);
    }
    .menu-nuevo-registro {
      position: absolute;
      bottom: calc(100% + 10px);
      right: 0;
      min-width: 210px;
      z-index: 46;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px;
      background: var(--fondo-panel, #fff);
      border: 1px solid var(--borde, #dce4dc);
      border-radius: 10px;
      box-shadow: 0 10px 26px rgba(25, 42, 35, 0.14);
    }
    .menu-nuevo-registro button {
      width: 100%;
      justify-content: flex-start;
      border: 0;
    }
    .acciones-compactas summary {
      list-style: none;
    }
    .acciones-compactas-lista {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }
    @media (min-width: 768px) {
      .selector-nuevo-registro {
        right: 24px;
        bottom: 24px;
      }
    }
    @media (max-width: 767px) {
      .filtros-historial {
        display: none;
      }
    }
  `,
  template: `
    <app-navegacion-mascota
      [mascotaId]="app.mascotaSeleccionada()"
      activa="historial"
      [ocupado]="ocupado()"
      [mostrarAyudaSinMascotas]="true"
      (cambio)="cambiarMascota()"
    />
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Historial veterinario' | traducir }}</h1>
      </div>
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    @if (confirmarSalida()) {
      <section class="panel confirmacion" role="alertdialog" aria-modal="false">
        <h2>{{ 'Tienes cambios sin guardar' | traducir }}</h2>
        <p>{{ '¿Quieres guardar lo que has escrito o cancelar la edición?' | traducir }}</p>
        <div class="pestanas">
          <button
            type="button"
            class="boton primario"
            [disabled]="ocupado()"
            (click)="guardarYSalir()"
          >
            {{ 'Guardar' | traducir }}
          </button>
          <button
            type="button"
            class="boton peligro"
            [disabled]="ocupado()"
            (click)="descartarYSalir()"
          >
            {{ 'Descartar' | traducir }}
          </button>
          <button type="button" class="boton" [disabled]="ocupado()" (click)="seguirEditando()">
            {{ 'Seguir editando' | traducir }}
          </button>
        </div>
      </section>
    }
    @if (app.mascota() && !editando() && !borrando()) {
      <div
        class="filtros filtros-historial"
        style="justify-content: space-between; align-items: center"
      >
        <div class="pestanas" role="group" [attr.aria-label]="'Tipo de registro' | traducir">
          <button
            type="button"
            class="boton pequeno"
            [attr.aria-pressed]="filtro() === ''"
            [class.primario]="filtro() === ''"
            (click)="filtro.set('')"
          >
            {{ 'Todos' | traducir }}
          </button>
          @for (t of tipos; track t.valor) {
            <button
              type="button"
              class="boton pequeno"
              [attr.aria-pressed]="filtro() === t.valor"
              [class.primario]="filtro() === t.valor"
              (click)="filtro.set(t.valor)"
            >
              {{ t.etiqueta | traducir }}
            </button>
          }
        </div>
      </div>
      @if (puedeEditar()) {
        <div class="selector-nuevo-registro">
          @if (selectorNuevo() && !filtro()) {
            <div class="menu-nuevo-registro" role="menu">
              @for (t of tipos; track t.valor) {
                <button
                  type="button"
                  role="menuitem"
                  class="boton"
                  (click)="selectorNuevo.set(false); nuevo(t.valor)"
                >
                  {{ t.etiqueta | traducir }}
                </button>
              }
            </div>
          }
          <button
            type="button"
            class="boton primario fab-anadir"
            [attr.aria-label]="'Nuevo registro' | traducir"
            [attr.aria-expanded]="!filtro() && selectorNuevo()"
            (click)="alPulsarAnadir()"
          >
            <span aria-hidden="true">{{ !filtro() && selectorNuevo() ? '×' : '+' }}</span>
          </button>
        </div>
      }
    }
    @if (editando()) {
      <section class="panel bloque" id="formulario-historial">
        <h2>
          {{
            (siguienteId
              ? 'Registrar siguiente administración'
              : registroId
                ? 'Corregir registro'
                : 'Nuevo registro'
            ) | traducir
          }}
          · {{ etiqueta(tipo) | traducir }}
        </h2>
        <app-formulario
          #formHistorial
          [campos]="campos"
          [valores]="valores"
          [ocupado]="ocupado()"
          (guardar)="guardar($event)"
          (cancelar)="editando.set(false); registroEditando.set(null)"
        />
        @if (registroEditando(); as reg) {
          <div class="pestanas" style="margin-top: 12px; justify-content: flex-end">
            <button
              type="button"
              class="boton peligro"
              [disabled]="ocupado()"
              (click)="editando.set(false); registroEditando.set(null); borrando.set(reg)"
            >
              {{ 'Eliminar' | traducir }}
            </button>
          </div>
        }
      </section>
    }
    @if (borrando()) {
      <section class="panel confirmacion">
        <h2>{{ 'Eliminar registro' | traducir }}</h2>
        <p>{{ 'El registro se ocultará y la corrección quedará auditada.' | traducir }}</p>
        <app-formulario
          #formBorrado
          [campos]="campoMotivo"
          [valores]="motivoVacio"
          [ocupado]="ocupado()"
          etiquetaGuardar="Eliminar"
          (guardar)="eliminar($event)"
          (cancelar)="borrando.set(null)"
        />
      </section>
    }
    @if (!editando() && !borrando()) {
      @if (pesos().length && (!filtro() || filtro() === 'pesos')) {
        <section class="panel bloque">
          <h2>{{ 'Histórico de pesos' | traducir }}</h2>
          <app-grafico
            titulo="Evolución del peso (kg)"
            tipo="linea"
            etiquetaDatos="Ver historial de peso"
            [destacado]="
              pesos().length ? ('Peso actual' | traducir) + ': ' + pesos().at(-1)!.titulo : ''
            "
            [filas]="graficoPesos()"
            [series]="['Peso (kg)']"
            [editable]="puedeEditar()"
            (editarFila)="editar(pesos()[$event])"
            (eliminarFila)="borrando.set(pesos()[$event])"
          />
        </section>
      }
      @if (filtro() !== 'pesos' || !pesos().length) {
        <section class="panel bloque">
          @for (r of filtrados(); track r.clase + ':' + r.id) {
            <article
              class="registro-historial"
              [class]="'registro-historial tarjeta-sem-' + semantica(r.clase)"
            >
              <div class="titulo-seccion">
                <div>
                  <span class="insignia" [class]="'insignia sem-' + semantica(r.clase)">{{
                    etiqueta(r.clase) | traducir
                  }}</span>
                  <h2>{{ r.titulo }}</h2>
                  <small>{{ r.fecha || ('Sin fecha' | traducir) }} · {{ r.autor }}</small>
                </div>
                <div class="pestanas">
                  @if (r.puede_editar) {
                    <button
                      type="button"
                      class="boton pequeno"
                      style="padding: 8px 10px; min-height: 38px"
                      [attr.aria-label]="'Editar' | traducir"
                      (click)="editar(r)"
                    >
                      <svg
                        aria-hidden="true"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                    </button>
                  }
                  @if (puedeSiguiente(r)) {
                    <button class="boton pequeno" (click)="siguiente(r)">
                      {{ 'Registrar administración' | traducir }}
                    </button>
                  }
                </div>
              </div>
              <dl class="ficha">
                @for (c of detalles(r); track c.clave) {
                  <div>
                    <dt>{{ c.etiqueta | traducir }}</dt>
                    <dd class="texto-libre">
                      @if (c.tipo === 'archivo') {
                        <a [href]="r['archivo_url']" [download]="r['archivo_nombre']"
                          >📎 {{ r['archivo_nombre'] }}</a
                        >
                      } @else {
                        {{ valor(r, c.clave) }}
                      }
                    </dd>
                  </div>
                }
              </dl>
            </article>
          } @empty {
            <p class="vacio">{{ 'No hay registros para este filtro.' | traducir }}</p>
          }
        </section>
      }
    }
  `,
})
export class HistorialComponent extends PaginaApi implements OnInit, OnDestroy {
  private readonly ruta = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private ultimaAccionSeq = 0;
  readonly registros = signal<RegistroSanitario[]>([]);
  readonly filtro = this.app.filtroHistorial;
  readonly confirmarSalida = signal(false);
  private resolverSalida: ((ok: boolean) => void) | null = null;
  private accionPendiente: (() => void) | null = null;
  private esperandoGuardado = false;
  private readonly formHistorial = viewChild<FormularioCamposComponent>('formHistorial');
  private readonly formBorrado = viewChild<FormularioCamposComponent>('formBorrado');
  constructor() {
    super();
    effect(() => {
      this.app.historialEditando.set(this.editando() || this.borrando() !== null);
    });
    effect(() => {
      const cmd = this.app.accionHistorial();
      if (!cmd || cmd.seq === this.ultimaAccionSeq) return;
      this.ultimaAccionSeq = cmd.seq;
      if (!this.editando() && !this.borrando()) return;
      this.accionPendiente = () => {
        if (cmd.accion === 'filtro') {
          this.filtro.set(cmd.filtro ?? '');
        } else {
          this.app.filtroHistorial.set('');
          if (window.history.length > 1) {
            this.location.back();
          } else {
            const id = this.app.mascotaSeleccionada();
            void this.router.navigate(id > 0 ? ['/mascotas', id] : ['/mascotas']);
          }
        }
      };
      this.confirmarSalida.set(true);
      setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    });
  }
  ngOnDestroy() {
    this.app.historialEditando.set(false);
  }
  puedeSalir(): Promise<boolean> {
    if (!this.editando() && !this.borrando()) {
      return Promise.resolve(true);
    }
    this.confirmarSalida.set(true);
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    return new Promise<boolean>((resolve) => {
      this.resolverSalida = resolve;
    });
  }
  guardarYSalir() {
    const form = this.editando() ? this.formHistorial() : this.formBorrado();
    this.esperandoGuardado = true;
    if (!form?.enviar()) {
      this.esperandoGuardado = false;
      this.confirmarSalida.set(false);
      this.resolverSalida?.(false);
      this.resolverSalida = null;
      this.accionPendiente = null;
    }
  }
  descartarYSalir() {
    this.confirmarSalida.set(false);
    this.editando.set(false);
    this.registroEditando.set(null);
    this.borrando.set(null);
    this.resolverSalida?.(true);
    this.resolverSalida = null;
    const accion = this.accionPendiente;
    this.accionPendiente = null;
    accion?.();
  }
  seguirEditando() {
    this.confirmarSalida.set(false);
    this.resolverSalida?.(false);
    this.resolverSalida = null;
    this.accionPendiente = null;
  }
  private completarSalidaSiPendiente() {
    if (!this.esperandoGuardado) return;
    this.esperandoGuardado = false;
    this.confirmarSalida.set(false);
    const accion = this.accionPendiente;
    this.accionPendiente = null;
    const resolve = this.resolverSalida;
    this.resolverSalida = null;
    if (this.error()) {
      resolve?.(false);
      return;
    }
    resolve?.(true);
    accion?.();
  }
  readonly pesos = computed(() =>
    this.registros()
      .filter((r) => r.clase === 'pesos')
      .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? '') || a.id - b.id),
  );
  readonly graficoPesos = computed<FilaGrafico[]>(() =>
    this.pesos().map((r) => ({
      etiqueta: r.fecha || '',
      valores: [Number(r['peso_kg'] ?? parseFloat(r.titulo)) || 0],
      editable: r.puede_editar,
    })),
  );
  readonly filtrados = computed(() =>
    this.registros().filter(
      (r) => r.clase !== 'pesos' && (!this.filtro() || r.clase === this.filtro()),
    ),
  );
  readonly editando = signal(false);
  readonly selectorNuevo = signal(false);
  readonly borrando = signal<RegistroSanitario | null>(null);
  readonly registroEditando = signal<RegistroSanitario | null>(null);
  readonly tipos = tiposHistorial;
  tipo = 'consultas';
  registroId = 0;
  siguienteId = 0;
  campos: Campo[] = [];
  valores: DatosFormulario = {};
  readonly motivoVacio = {};
  readonly campoMotivo: Campo[] = [
    {
      clave: 'motivo_correccion',
      etiqueta: 'Motivo de la corrección',
      tipo: 'textarea',
      requerido: true,
      max: 1000,
    },
  ];
  ngOnInit() {
    const p = this.ruta.snapshot.queryParamMap;
    if (p.has('mascota')) this.app.mascotaSeleccionada.set(Number(p.get('mascota')));
    void this.ejecutar(async () => {
      await this.cargar();
      const r = this.registros().find(
        (r) => r.id === Number(p.get('siguiente')) && r.clase === p.get('tipo'),
      );
      if (r) this.siguiente(r);
    });
  }
  async cargar() {
    this.registros.set(
      this.app.conectado() && this.app.mascotaSeleccionada()
        ? await this.api.get<RegistroSanitario[]>(
            `mascotas/${this.app.mascotaSeleccionada()}/historial`,
          )
        : [],
    );
  }
  cambiarMascota() {
    this.editando.set(false);
    this.borrando.set(null);
    void this.ejecutar(() => this.cargar());
  }
  semantica(clase: string) {
    if (clase === 'consultas' || clase === 'vacunas') return 'historial';
    if (clase === 'desparasitaciones' || clase === 'pesos') return 'tratamientos';
    if (clase === 'alergias') return 'emergencia';
    return 'marca';
  }
  etiqueta(tipo: string) {
    return this.tipos.find((t) => t.valor === tipo)?.etiqueta ?? tipo;
  }
  alPulsarAnadir() {
    const tipo = this.filtro();
    if (tipo) {
      this.selectorNuevo.set(false);
      this.nuevo(tipo);
      return;
    }
    this.selectorNuevo.set(!this.selectorNuevo());
  }
  nuevo(tipo: string) {
    this.tipo = tipo;
    this.registroId = 0;
    this.siguienteId = 0;
    this.registroEditando.set(null);
    this.campos = camposHistorial(tipo);
    const hoy = fechaLocal();
    this.valores = {
      fecha_consulta: hoy,
      fecha_administracion: hoy,
      fecha_aplicacion: hoy,
      fecha_peso: hoy,
      fecha_otro: hoy,
      fecha_archivo: hoy,
    };
    this.borrando.set(null);
    this.editando.set(true);
    this.error.set('');
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }
  editar(r: RegistroSanitario) {
    this.nuevo(r.clase);
    this.registroId = r.id;
    this.registroEditando.set(r);
    this.valores = formularioDe(r);
    this.campos = [...this.campos, ...this.campoMotivo];
  }
  siguiente(r: RegistroSanitario) {
    this.nuevo(r.clase);
    this.siguienteId = r.id;
    this.valores = {
      ...formularioDe(r),
      fecha_administracion: fechaLocal(),
      fecha_aplicacion: fechaLocal(),
      proxima_dosis_fecha: null,
      proxima_aplicacion_fecha: null,
    };
  }
  puedeEditar() {
    return puedeCuidar(this.app.mascota(), 'historial');
  }
  puedeSiguiente(r: RegistroSanitario) {
    return (
      this.puedeEditar() &&
      ['vacunas', 'desparasitaciones'].includes(r.clase) &&
      !r.prevision_atendida_en &&
      Boolean(r['proxima_dosis_fecha'] || r['proxima_aplicacion_fecha'])
    );
  }
  detalles(r: RegistroSanitario) {
    return camposHistorial(r.clase).filter((c) => {
      const v = r[c.tipo === 'archivo' ? c.clave + '_url' : c.clave];
      return v !== null && v !== undefined && v !== '';
    });
  }
  valor(r: RegistroSanitario, c: string) {
    return String(r[c] ?? '');
  }
  guardar(d: DatosFormulario) {
    void this.ejecutar(async () => {
      let ruta = `mascotas/${this.app.mascotaSeleccionada()}/historial/${this.tipo}`;
      if (this.siguienteId) ruta += `/${this.siguienteId}/siguiente`;
      else if (this.registroId) ruta += `/${this.registroId}`;
      await this.api.enviar(this.registroId ? 'PATCH' : 'POST', ruta, d);
      this.editando.set(false);
      this.registroEditando.set(null);
      await this.cargar();
      this.completarSalidaSiPendiente();
    }, 'Registro guardado.');
  }
  eliminar(d: DatosFormulario) {
    const r = this.borrando()!;
    void this.ejecutar(async () => {
      await this.api.enviar(
        'DELETE',
        `mascotas/${this.app.mascotaSeleccionada()}/historial/${r.clase}/${r.id}`,
        d,
      );
      this.borrando.set(null);
      await this.cargar();
      this.completarSalidaSiPendiente();
    }, 'Registro eliminado.');
  }
}
