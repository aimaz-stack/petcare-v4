import { Component, computed, inject, OnInit, signal, viewChild } from '@angular/core';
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
        <p>{{ 'Las instrucciones claras. Cada administración con su historia.' | traducir }}</p>
      </div>
      @if (puedeEditar()) {
        <button class="boton primario" (click)="nuevo()">
          {{ 'Nuevo tratamiento' | traducir }}
        </button>
      }
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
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
          [campos]="camposCierre"
          [valores]="valoresCierre"
          [ocupado]="ocupado()"
          (guardar)="cerrar($event)"
          (cancelar)="cerrando.set(null)"
        />
      </section>
    }
    <div class="lista-tratamientos">
      @for (t of tratamientos(); track t.id) {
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
            <div class="pestanas">
              @if (puedeEditar(t) && t.estado === 'en_curso') {
                <button class="boton pequeno" (click)="editar(t)">
                  {{ 'Cambiar pauta' | traducir }}</button
                ><button class="boton pequeno" (click)="cerrando.set(t)">
                  {{ 'Finalizar o cancelar' | traducir }}
                </button>
              }
              <button class="boton" (click)="seleccionar(t)">{{ 'Ver dosis' | traducir }}</button>
            </div>
          </div>
          <p class="texto-libre">{{ t.version_actual.indicaciones }}</p>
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
    @if (seleccionado(); as t) {
      <section class="panel bloque">
        <h2>{{ 'Dosis de' | traducir }} {{ t.nombre }}</h2>
        <div class="filtros">
          <label>{{ 'Desde' | traducir }}<input type="date" [(ngModel)]="desde" /></label
          ><label>{{ 'Hasta' | traducir }}<input type="date" [(ngModel)]="hasta" /></label
          ><button class="boton" (click)="consultarDosis()" [disabled]="ocupado()">
            {{ 'Consultar' | traducir }}
          </button>
        </div>
        @for (d of dosis(); track d.dosis_clave) {
          <article class="actividad">
            <div class="actividad-texto">
              <strong>{{ d.fecha_hora_programada | fechaLocalizada: 'medium' }}</strong
              ><small>{{ d.cantidad }} {{ d.unidad }} · {{ d.estado | traducir }}</small>
              @if (d.resolucion) {
                <small
                  >{{ d.resolucion.fecha_hora_real }} · {{ d.resolucion.cantidad_real }}
                  {{ d.resolucion.unidad_real }}</small
                >
              }
            </div>
            @if (puedeRegistrar()) {
              @if (!d.resolucion && !d.cancelado) {
                <button class="boton pequeno" (click)="resolver(d)">
                  {{ 'Registrar dosis' | traducir }}
                </button>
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
    @if (resolviendo()) {
      <section class="panel bloque">
        <h2>{{ (resolviendo()!.resolucion ? 'Corregir dosis' : 'Registrar dosis') | traducir }}</h2>
        <p>{{ resolviendo()!.fecha_hora_programada | fechaLocalizada: 'medium' }}</p>
        <app-formulario
          [campos]="camposResolucion"
          [valores]="valoresResolucion"
          [ocupado]="ocupado()"
          (guardar)="guardarDosis($event)"
          (cancelar)="resolviendo.set(null)"
        />
      </section>
    }
  `,
})
export class TratamientosComponent extends PaginaApi implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  readonly tratamientos = signal<Tratamiento[]>([]);
  readonly seleccionado = signal<Tratamiento | null>(null);
  readonly dosis = signal<Dosis[]>([]);
  readonly editando = signal(false);
  readonly cerrando = signal<Tratamiento | null>(null);
  readonly resolviendo = signal<Dosis | null>(null);
  readonly editado = signal<Tratamiento | null>(null);
  readonly altaMedicamento = signal(false);
  readonly catalogo: AltaCatalogo = { tipo: 'medicamentos' };
  readonly stockObjetivo = signal(0);
  private readonly formularioPauta = viewChild<FormularioCamposComponent>('pauta');
  readonly campos = computed(() =>
    camposTratamiento(Boolean(this.editado()), this.app.medicamentos()),
  );
  valores: DatosFormulario = {};
  camposResolucion: Campo[] = [];
  valoresResolucion: DatosFormulario = {};
  desde = fechaLocal();
  hasta = fechaLocal(new Date(Date.now() + 7 * 86400000));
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
    this.tratamientos.set(
      this.app.conectado() && this.app.mascotaSeleccionada()
        ? await this.api.get<Tratamiento[]>(
            `mascotas/${this.app.mascotaSeleccionada()}/tratamientos`,
          )
        : [],
    );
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
  }
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      const d = { ...datos };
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
    }, 'Tratamiento guardado.');
  }
  seleccionar(t: Tratamiento) {
    this.seleccionado.set(t);
    this.resolviendo.set(null);
    this.consultarDosis();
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
    }, 'Dosis registrada.');
  }
}
