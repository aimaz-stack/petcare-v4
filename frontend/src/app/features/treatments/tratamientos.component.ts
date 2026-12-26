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
import { FormsModule } from '@angular/forms';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { NavegacionMascotaComponent } from '../../shared/components/navegacion-mascota.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import {
  DatosFormulario,
  Dosis,
  fechaLocal,
  formularioDe,
  instanteLocal,
  instanteUtc,
  Tratamiento,
} from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { camposDosis, camposTratamiento } from './campos-tratamiento';
import { puedeCuidar } from '../../shared/models/permisos';
import {
  AltaCatalogo,
  AltaCatalogoComponent,
} from '../../shared/components/alta-catalogo.component';
import { StockTratamientoComponent } from './stock-tratamiento.component';
@Component({
  imports: [
    FormsModule,
    FormularioCamposComponent,
    EstadoPaginaComponent,
    NavegacionMascotaComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
    AltaCatalogoComponent,
    StockTratamientoComponent,
  ],
  styles: `
    @media (max-width: 767px) {
      .acciones-tratamiento-escritorio {
        display: none;
      }
    }
  `,
  template: `
    <app-navegacion-mascota
      [mascotaId]="app.mascotaSeleccionada()"
      activa="tratamientos"
      [ocupado]="ocupado()"
      [mostrarAyudaSinMascotas]="true"
      (cambio)="cambiarMascota()"
    />
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Tratamientos' | traducir }}</h1>
      </div>
      @if (puedeEditar()) {
        <button class="boton primario" (click)="nuevo()">
          {{ 'Nuevo tratamiento' | traducir }}
        </button>
      }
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
    @if (editando()) {
      <section class="panel bloque">
        <h2>{{ (editado() ? 'Cambiar pauta' : 'Nuevo tratamiento') | traducir }}</h2>
        @if (altaMedicamento()) {
          <app-alta-catalogo
            [alta]="catalogo"
            (creado)="seleccionarMedicamento($event)"
            (cancelar)="altaMedicamento.set(false)"
          />
        }
        <app-formulario
          #pauta
          [campos]="campos()"
          [valores]="valores"
          [ocupado]="ocupado() || altaMedicamento()"
          (accionCampo)="altaMedicamento.set(true)"
          (guardar)="guardar($event)"
          (cancelar)="editando.set(false)"
        />
      </section>
    }
    @if (cerrando()) {
      <section class="panel confirmacion">
        <h2>{{ 'Cerrar tratamiento' | traducir }}</h2>
        <app-formulario
          #cierre
          [campos]="camposCierre"
          [valores]="valoresCierre"
          [ocupado]="ocupado()"
          (guardar)="cerrar($event)"
          (cancelar)="cerrando.set(null)"
        />
      </section>
    }
    @if (!resolviendo()) {
      <div class="lista-tratamientos">
        @for (t of seleccionado() ? [seleccionado()!] : tratamientosOrdenados(); track t.id) {
          <section class="panel" [id]="'tratamiento-' + t.id">
            <div class="titulo-seccion">
              <div>
                <span class="insignia">{{ t.estado | traducir }}</span>
                <h2>{{ t.nombre }}</h2>
                <small
                  >{{ t.tipo | traducir }} · {{ 'Versión' | traducir }}
                  {{ t.version_actual.numero_version }}</small
                >
              </div>
              @if (seleccionado()) {
                <div class="pestanas acciones-tratamiento-escritorio">
                  <button type="button" class="boton pequeno" (click)="volverLista()">
                    ← {{ 'Atrás' | traducir }}
                  </button>
                  @if (puedeEditar(t) && t.estado === 'en_curso') {
                    <button class="boton pequeno" (click)="editar(t)">
                      {{ 'Cambiar pauta' | traducir }}</button
                    ><button class="boton pequeno" (click)="cerrando.set(t)">
                      {{ 'Finalizar o cancelar' | traducir }}
                    </button>
                  }
                  <button
                    type="button"
                    class="boton pequeno"
                    [class.primario]="verFuturos()"
                    [attr.aria-pressed]="verFuturos()"
                    (click)="alternarFuturos()"
                  >
                    {{ 'Ver futuros' | traducir }}
                  </button>
                  @if (t.dosis_atrasadas_cantidad && puedeRegistrar()) {
                    <button class="boton primario" (click)="administrarPendientes(t)">
                      {{ 'Administrar' | traducir }}
                    </button>
                  }
                  <button class="boton" (click)="verTodasDosis()">
                    {{ 'Ver dosis' | traducir }}
                  </button>
                </div>
              } @else {
                <button
                  type="button"
                  class="boton pequeno"
                  style="padding: 8px 10px; min-height: 38px"
                  [attr.aria-label]="'Editar' | traducir"
                  (click)="seleccionar(t)"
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
            </div>
            <p class="texto-libre">{{ t.version_actual.indicaciones }}</p>
            @if (t.dosis_atrasadas_cantidad) {
              <p class="aviso-error">
                <strong>{{ t.dosis_atrasadas_cantidad }}</strong>
                {{
                  (t.dosis_atrasadas_cantidad === 1
                    ? 'dosis atrasada sin administrar desde'
                    : 'dosis atrasadas sin administrar desde'
                  ) | traducir
                }}
                {{ t.dosis_atrasadas_desde! | fechaLocalizada: 'medium' }}
              </p>
            }
            <p>
              {{ t.version_actual.tipo_frecuencia | traducir }} · {{ t.version_actual.cantidad }}
              {{ t.version_actual.unidad }} · {{ t.version_actual.fecha_inicio }} →
              {{ t.version_actual.fecha_fin || ('Sin fecha de fin' | traducir) }}
            </p>
            <details>
              <summary>{{ 'Historial de pautas' | traducir }}</summary>
              @for (v of t.versiones; track v.id) {
                <article class="registro-auditoria">
                  <strong>{{ 'Versión' | traducir }} {{ v.numero_version }}</strong>
                  <p>
                    {{ v.tipo_frecuencia | traducir }} · {{ v.horarios?.join(', ') }} ·
                    {{ v.intervalo_horas }} · {{ v.dias_semana?.join(', ') }}
                  </p>
                  <p>{{ v.indicaciones }}</p>
                  <small>{{ v.motivo_cambio }}</small>
                </article>
              }
            </details>
            <app-stock-tratamiento
              [tratamiento]="t"
              [ruta]="'mascotas/' + t.mascota_id + '/tratamientos/' + t.id"
              [editable]="puedeEditar()"
              [abrir]="stockObjetivo() === t.id"
              (actualizado)="actualizarStock($event)"
            />
          </section>
        } @empty {
          <p class="panel vacio">{{ 'No hay tratamientos para esta mascota.' | traducir }}</p>
        }
      </div>
    }
    @if (seleccionado(); as t) {
      @if (resolviendo()) {
        <section class="panel bloque" style="margin-bottom: 16px">
          <h2>
            {{ (resolviendo()!.resolucion ? 'Corregir dosis' : 'Registrar dosis') | traducir }}
          </h2>
          <p>{{ resolviendo()!.fecha_hora_programada | fechaLocalizada: 'medium' }}</p>
          @if (sinStock()) {
            <p class="aviso-error">
              {{
                'No hay stock suficiente para registrar esta dosis. Recarga el stock primero.'
                  | traducir
              }}
            </p>
          }
          <app-formulario
            #dosisForm
            [campos]="camposResolucion"
            [valores]="valoresResolucion"
            [ocupado]="ocupado()"
            (guardar)="guardarDosis($event)"
            (cancelar)="resolviendo.set(null)"
          />
        </section>
      } @else {
        <section class="panel bloque" id="panel-dosis">
          <div class="titulo-seccion">
            <h2>
              {{ (soloPendientes() ? 'Dosis pendientes de' : 'Dosis de') | traducir }}
              {{ t.nombre }}
            </h2>
            <div class="pestanas">
              <button
                type="button"
                class="boton pequeno"
                [class.primario]="verFuturos()"
                [attr.aria-pressed]="verFuturos()"
                (click)="alternarFuturos()"
              >
                {{ 'Ver futuros' | traducir }}
              </button>
              @if (t.dosis_atrasadas_cantidad && puedeRegistrar()) {
                <button
                  type="button"
                  class="boton pequeno"
                  [disabled]="ocupado()"
                  (click)="marcarAtrasadasLeidas(t)"
                >
                  {{ 'Marcar atrasadas como leídas' | traducir }}
                </button>
              }
              @if (soloPendientes()) {
                <button class="boton pequeno" (click)="soloPendientes.set(false)">
                  {{ 'Ver todas las dosis' | traducir }}
                </button>
              }
            </div>
          </div>
          <div class="filtros">
            <label>{{ 'Desde' | traducir }}<input type="date" [(ngModel)]="desde" /></label
            ><label>{{ 'Hasta' | traducir }}<input type="date" [(ngModel)]="hasta" /></label
            ><button class="boton" (click)="consultarDosis()" [disabled]="ocupado()">
              {{ 'Consultar' | traducir }}
            </button>
          </div>
          @for (d of dosisVisibles(); track d.dosis_clave) {
            <article class="actividad">
              <div class="actividad-texto">
                <strong>{{ d.fecha_hora_programada | fechaLocalizada: 'medium' }}</strong
                ><small
                  >{{ d.cantidad }} {{ d.unidad }} ·
                  {{
                    (d.estado === 'leida' ? 'No administrada (leída)' : d.estado) | traducir
                  }}</small
                >
                @if (d.resolucion; as res) {
                  @if (res.fecha_hora_real) {
                    <small
                      >{{ res.fecha_hora_real | fechaLocalizada: 'medium' }} ·
                      {{ res.cantidad_real }} {{ res.unidad_real }}</small
                    >
                  } @else if (res.motivo_omision) {
                    <small>{{ res.motivo_omision }}</small>
                  }
                }
              </div>
              @if (puedeRegistrar()) {
                @if (esPendienteAccionable(d)) {
                  <div class="pestanas">
                    <button class="boton pequeno primario" (click)="resolver(d)">
                      {{ 'Administrar' | traducir }}
                    </button>
                    <button
                      type="button"
                      class="boton pequeno"
                      [disabled]="ocupado()"
                      (click)="marcarDosisLeida(d)"
                    >
                      {{ 'Marcar leído' | traducir }}
                    </button>
                    <button
                      class="boton pequeno peligro"
                      [disabled]="ocupado()"
                      (click)="borrarDosis(d)"
                    >
                      {{ 'Borrar' | traducir }}
                    </button>
                  </div>
                } @else if (puedeCorregir(d)) {
                  <button class="boton pequeno" (click)="resolver(d)">
                    {{ 'Corregir' | traducir }}
                  </button>
                }
              }
            </article>
          } @empty {
            <p class="vacio">{{ 'No hay dosis en este intervalo.' | traducir }}</p>
          }
        </section>
      }
    }
  `,
})
export class TratamientosComponent extends PaginaApi implements OnInit, OnDestroy {
  private readonly ruta = inject(ActivatedRoute);
  private ultimaAccionSeq = 0;
  constructor() {
    super();
    effect(() => {
      const t = this.seleccionado();
      this.app.tratamientoActivo.set(
        t
          ? {
              id: t.id,
              nombre: t.nombre,
              puedeEditar: this.puedeEditar(t),
              puedeRegistrar: this.puedeRegistrar(),
              tieneAtrasadas: Boolean(t.dosis_atrasadas_cantidad),
              enCurso: t.estado === 'en_curso',
            }
          : null,
      );
    });
    effect(() => {
      const cmd = this.app.accionTratamiento();
      const t = this.seleccionado();
      if (!cmd || !t || cmd.seq === this.ultimaAccionSeq) return;
      this.ultimaAccionSeq = cmd.seq;
      if (this.editando() || this.cerrando() || this.resolviendo()) {
        this.accionPendiente = () => this.ejecutarAccionTratamiento(cmd.accion, t);
        this.confirmarSalida.set(true);
        return;
      }
      this.ejecutarAccionTratamiento(cmd.accion, t);
    });
  }
  private ejecutarAccionTratamiento(
    accion: 'atras' | 'pauta' | 'cerrar' | 'administrar' | 'dosis',
    t: Tratamiento,
  ) {
    if (accion === 'atras') this.volverLista();
    else if (accion === 'pauta') this.editar(t);
    else if (accion === 'cerrar') this.cerrando.set(t);
    else if (accion === 'administrar') this.administrarPendientes(t);
    else if (accion === 'dosis') this.verTodasDosis();
  }
  puedeSalir(): Promise<boolean> {
    if (!this.editando() && !this.cerrando() && !this.resolviendo()) {
      return Promise.resolve(true);
    }
    this.confirmarSalida.set(true);
    return new Promise<boolean>((resolve) => {
      this.resolverSalida = resolve;
    });
  }
  guardarYSalir() {
    const form = this.editando()
      ? this.formularioPauta()
      : this.cerrando()
        ? this.formularioCierre()
        : this.formularioDosis();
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
    this.cerrando.set(null);
    this.resolviendo.set(null);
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
  ngOnDestroy() {
    this.app.tratamientoActivo.set(null);
  }
  volverLista() {
    this.seleccionado.set(null);
    this.editando.set(false);
    this.cerrando.set(null);
    this.resolviendo.set(null);
    this.app.tratamientoActivo.set(null);
  }
  verTodasDosis() {
    this.soloPendientes.set(false);
    setTimeout(() =>
      document.getElementById('panel-dosis')?.scrollIntoView({ behavior: 'smooth' }),
    );
  }
  readonly tratamientos = signal<Tratamiento[]>([]);
  readonly tratamientosOrdenados = computed(() =>
    [...this.tratamientos()].sort(
      (a, b) => (a.tipo === 'medicamento' ? 0 : 1) - (b.tipo === 'medicamento' ? 0 : 1),
    ),
  );
  readonly seleccionado = signal<Tratamiento | null>(null);
  readonly sinStock = computed(() => {
    const s = this.seleccionado()?.resumen_stock;
    return s ? s.unidades_disponibles <= 0 : false;
  });
  readonly dosis = signal<Dosis[]>([]);
  readonly soloPendientes = signal(false);
  readonly verFuturos = signal(false);
  readonly ultimaAtrasadaCuidado = computed(() => {
    if (this.seleccionado()?.tipo !== 'cuidado') return null;
    const atrasadas = this.dosis().filter(
      (d) => !d.resolucion && !d.cancelado && d.estado === 'atrasada',
    );
    return atrasadas.at(-1)?.dosis_clave ?? null;
  });
  readonly dosisVisibles = computed(() => {
    const hoy = fechaLocal();
    const lista = this.verFuturos()
      ? this.dosis()
      : this.dosis().filter((d) => d.fecha_hora_programada.slice(0, 10) <= hoy);
    if (!this.soloPendientes()) return lista;
    return lista.filter((d) => this.esPendienteAccionable(d));
  });
  esPendienteAccionable(d: Dosis) {
    if (d.resolucion || d.cancelado) return false;
    if (d.estado !== 'atrasada' && d.estado !== 'pendiente') return false;
    if (this.seleccionado()?.tipo === 'cuidado' && d.estado === 'atrasada') {
      return d.dosis_clave === this.ultimaAtrasadaCuidado();
    }
    return true;
  }
  readonly editando = signal(false);
  readonly confirmarSalida = signal(false);
  private resolverSalida: ((ok: boolean) => void) | null = null;
  private accionPendiente: (() => void) | null = null;
  private esperandoGuardado = false;
  readonly cerrando = signal<Tratamiento | null>(null);
  readonly resolviendo = signal<Dosis | null>(null);
  readonly editado = signal<Tratamiento | null>(null);
  readonly altaMedicamento = signal(false);
  readonly catalogo: AltaCatalogo = { tipo: 'medicamentos' };
  readonly stockObjetivo = signal(0);
  private readonly formularioPauta = viewChild<FormularioCamposComponent>('pauta');
  private readonly formularioCierre = viewChild<FormularioCamposComponent>('cierre');
  private readonly formularioDosis = viewChild<FormularioCamposComponent>('dosisForm');
  readonly campos = computed(() =>
    camposTratamiento(Boolean(this.editado()), this.app.medicamentos()),
  );
  valores: DatosFormulario = {};
  camposResolucion: Campo[] = [];
  valoresResolucion: DatosFormulario = {};
  desde = fechaLocal();
  hasta = fechaLocal();
  readonly valoresCierre: DatosFormulario = { estado: 'finalizado' };
  readonly camposCierre: Campo[] = [
    {
      clave: 'estado',
      etiqueta: 'Estado',
      tipo: 'select',
      requerido: true,
      opciones: [
        { valor: 'finalizado', etiqueta: 'Finalizar' },
        { valor: 'cancelado', etiqueta: 'Cancelar tratamiento' },
      ],
    },
    { clave: 'motivo', etiqueta: 'Motivo', tipo: 'textarea', requerido: true, max: 1000 },
  ];
  ngOnInit() {
    const p = this.ruta.snapshot.queryParamMap;
    const id = Number(p.get('mascota'));
    if (this.app.mascotas().some((m) => m.id === id)) this.app.mascotaSeleccionada.set(id);
    if (p.has('fecha')) {
      this.desde = p.get('fecha')!;
      this.hasta = this.desde;
    }
    void this.ejecutar(async () => {
      await this.cargar();
      const t = this.tratamientos().find((t) => t.id === Number(p.get('tratamiento')));
      if (t) {
        if (p.get('stock') === '1') {
          this.stockObjetivo.set(t.id);
          return;
        }
        this.seleccionado.set(t);
        await this.cargarDosis();
        const d = this.dosis().find((d) => d.dosis_clave === p.get('dosis'));
        if (d && this.puedeRegistrar() && !d.cancelado && !d.resolucion) this.resolver(d);
      }
    });
  }
  async cargar() {
    const lista =
      this.app.conectado() && this.app.mascotaSeleccionada()
        ? await this.api.get<Tratamiento[]>(
            `mascotas/${this.app.mascotaSeleccionada()}/tratamientos`,
          )
        : [];
    this.tratamientos.set(lista);
    this.actualizarAvisoStock();
    const actual = this.seleccionado();
    if (actual) {
      this.seleccionado.set(lista.find((t) => t.id === actual.id) ?? null);
    }
  }
  cambiarMascota() {
    this.seleccionado.set(null);
    this.editando.set(false);
    this.altaMedicamento.set(false);
    this.stockObjetivo.set(0);
    this.cerrando.set(null);
    this.resolviendo.set(null);
    void this.ejecutar(() => this.cargar());
  }
  puedeEditar(_t?: Tratamiento) {
    return puedeCuidar(this.app.mascota(), 'tratamientos');
  }
  puedeRegistrar() {
    return puedeCuidar(this.app.mascota(), 'dosis');
  }
  nuevo() {
    this.editado.set(null);
    this.altaMedicamento.set(false);
    this.valores = {
      tipo: 'medicamento',
      fecha_inicio: fechaLocal(),
      tipo_frecuencia: 'diaria',
      horarios: ['09:00'],
      dias_semana: [],
      hora_inicio: '09:00',
    };
    this.editando.set(true);
  }
  editar(t: Tratamiento) {
    this.editado.set(t);
    this.altaMedicamento.set(false);
    this.valores = {
      ...formularioDe(t.version_actual),
      nombre: t.nombre,
      tipo: t.tipo,
      medicamento_id: t.medicamento_id ?? null,
      hora_inicio: t.version_actual.hora_inicio ?? '09:00',
    };
    this.editando.set(true);
  }
  seleccionarMedicamento(id: number) {
    this.formularioPauta()?.cambiarCampo('medicamento_id', id);
    this.altaMedicamento.set(false);
  }
  actualizarStock(t: Tratamiento) {
    this.tratamientos.update((ts) => ts.map((a) => (a.id === t.id ? t : a)));
    if (this.seleccionado()?.id === t.id) this.seleccionado.set(t);
    this.actualizarAvisoStock();
  }
  private actualizarAvisoStock() {
    const id = this.app.mascotaSeleccionada();
    const alerta = this.tratamientos().some(
      (t) =>
        t.estado === 'en_curso' &&
        t.resumen_stock &&
        (t.resumen_stock.alerta || t.resumen_stock.unidades_disponibles <= 0),
    );
    this.app.mascotas.update((ms) =>
      ms.map((m) => (m.id === id ? { ...m, alerta_stock: alerta } : m)),
    );
  }
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      const d: DatosFormulario = {
        ...datos,
        zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      };
      if (d['tipo_frecuencia'] === 'unica') d['fecha_fin'] = d['fecha_inicio'];
      if (d['tipo_frecuencia'] !== 'cada_horas') {
        d['intervalo_horas'] = null;
        d['hora_inicio'] = null;
      } else d['horarios'] = null;
      if (d['tipo_frecuencia'] !== 'dias_semana') d['dias_semana'] = null;
      const editado = this.editado();
      const t = await this.api.enviar<Tratamiento>(
        editado ? 'PATCH' : 'POST',
        `mascotas/${this.app.mascotaSeleccionada()}/tratamientos${editado ? '/' + editado.id : ''}`,
        d,
      );
      await this.cargar();
      this.editando.set(false);
      this.seleccionado.set(t);
      if (!editado && t.medicamento_id) this.stockObjetivo.set(t.id);
      await this.cargarDosis();
      this.completarSalidaSiPendiente();
    }, 'Tratamiento guardado.');
  }
  seleccionar(t: Tratamiento, pendientes = false) {
    this.soloPendientes.set(pendientes);
    this.seleccionado.set(t);
    this.resolviendo.set(null);
    this.consultarDosis();
  }
  administrarPendientes(t: Tratamiento) {
    if (t.dosis_atrasadas_desde) {
      this.desde = t.dosis_atrasadas_desde.slice(0, 10);
      this.hasta = fechaLocal();
    }
    this.seleccionar(t, true);
    setTimeout(() =>
      document.getElementById('panel-dosis')?.scrollIntoView({ behavior: 'smooth' }),
    );
  }
  alternarFuturos() {
    const nuevo = !this.verFuturos();
    this.verFuturos.set(nuevo);
    const hoy = fechaLocal();
    if (nuevo && this.hasta <= hoy) {
      this.hasta = fechaLocal(new Date(Date.now() + 7 * 86400000));
      this.consultarDosis();
    } else if (!nuevo && this.hasta > hoy) {
      this.hasta = hoy;
      this.consultarDosis();
    }
  }
  marcarDosisLeida(d: Dosis) {
    void this.ejecutar(async () => {
      await this.api.enviar(
        'POST',
        `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${d.tratamiento_id}/dosis`,
        {
          estado: 'leida',
          motivo_omision: 'No administrada (leída)',
          version_tratamiento_id: d.version_tratamiento_id,
          fecha_hora_programada: d.fecha_hora_programada,
        },
      );
      await Promise.all([this.cargar(), this.cargarDosis()]);
    }, 'Marcado como leído.');
  }
  marcarAtrasadasLeidas(t: Tratamiento) {
    void this.ejecutar(async () => {
      const desde =
        t.dosis_atrasadas_desde?.slice(0, 10) ?? fechaLocal(new Date(Date.now() - 365 * 86400000));
      const hasta = fechaLocal();
      const lista = await this.api.get<Dosis[]>(
        `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${t.id}/dosis?desde=${desde}&hasta=${hasta}`,
      );
      let atrasadas = lista.filter((d) => d.estado === 'atrasada' && !d.resolucion && !d.cancelado);
      if (t.tipo === 'cuidado') atrasadas = atrasadas.slice(-1);
      for (const d of atrasadas) {
        await this.api.enviar(
          'POST',
          `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${t.id}/dosis`,
          {
            estado: 'leida',
            motivo_omision: 'No administrada (leída)',
            version_tratamiento_id: d.version_tratamiento_id,
            fecha_hora_programada: d.fecha_hora_programada,
          },
        );
      }
      await Promise.all([this.cargar(), this.cargarDosis()]);
    }, 'Dosis atrasadas marcadas como leídas.');
  }
  borrarDosis(d: Dosis) {
    void this.ejecutar(async () => {
      await this.api.enviar(
        'POST',
        `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${d.tratamiento_id}/dosis`,
        {
          estado: 'omitida',
          motivo_omision: 'Descartada por antigüedad',
          version_tratamiento_id: d.version_tratamiento_id,
          fecha_hora_programada: d.fecha_hora_programada,
        },
      );
      await Promise.all([this.cargar(), this.cargarDosis()]);
    }, 'Dosis descartada.');
  }
  consultarDosis() {
    void this.ejecutar(() => this.cargarDosis());
  }
  async cargarDosis() {
    if (this.seleccionado())
      this.dosis.set(
        await this.api.get<Dosis[]>(
          `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${this.seleccionado()!.id}/dosis?desde=${this.desde}&hasta=${this.hasta}`,
        ),
      );
  }
  cerrar(d: DatosFormulario) {
    void this.ejecutar(async () => {
      await this.api.enviar(
        'POST',
        `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${this.cerrando()!.id}/cerrar`,
        d,
      );
      this.cerrando.set(null);
      await this.cargar();
      if (this.seleccionado()) await this.cargarDosis();
      this.completarSalidaSiPendiente();
    }, 'Tratamiento cerrado.');
  }
  puedeCorregir(d: Dosis) {
    return (
      !!d.resolucion &&
      (this.app.mascota()?.permiso === 'propietario' ||
        d.resolucion.registrado_por_id === this.app.usuario()?.id)
    );
  }
  resolver(d: Dosis) {
    this.resolviendo.set(d);
    this.valoresResolucion = d.resolucion
      ? {
          ...formularioDe(d.resolucion),
          fecha_hora_real: instanteLocal(d.resolucion.fecha_hora_real),
        }
      : {
          estado: 'administrada',
          fecha_hora_real: instanteLocal(),
          cantidad_real: d.cantidad,
          unidad_real: d.unidad,
        };
    this.camposResolucion = [
      ...camposDosis,
      ...(d.resolucion
        ? [
            {
              clave: 'motivo_correccion',
              etiqueta: 'Motivo de la corrección',
              tipo: 'textarea',
              requerido: true,
              max: 1000,
            } as Campo,
          ]
        : []),
    ];
  }
  guardarDosis(datos: DatosFormulario) {
    const dosis = this.resolviendo()!;
    void this.ejecutar(async () => {
      const d = {
        ...datos,
        fecha_hora_real:
          datos['estado'] === 'administrada' ? instanteUtc(datos['fecha_hora_real']) : null,
        realizado_por_usuario_id: datos['realizado_por_nombre'] ? null : this.app.usuario()!.id,
        version_tratamiento_id: dosis.version_tratamiento_id,
        fecha_hora_programada: dosis.fecha_hora_programada,
      };
      await this.api.enviar(
        dosis.resolucion ? 'PATCH' : 'POST',
        `mascotas/${this.app.mascotaSeleccionada()}/tratamientos/${dosis.tratamiento_id}/dosis${dosis.resolucion ? '/' + dosis.resolucion.id : ''}`,
        d,
      );
      this.resolviendo.set(null);
      await Promise.all([this.cargar(), this.cargarDosis()]);
      this.completarSalidaSiPendiente();
    }, 'Dosis registrada.');
  }
}
