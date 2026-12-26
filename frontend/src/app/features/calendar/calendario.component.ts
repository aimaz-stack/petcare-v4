import { descargarAgenda } from '../../shared/utils/exportar-agenda';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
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
  Colaborador,
  DatosFormulario,
  Evento,
  fechaLocal,
  formularioDe,
  instanteLocal,
  instanteUtc,
  RegistroSanitario,
} from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { sumarDias } from '../../shared/models/estadisticas';
import { ServicioIdioma } from '../../core/services/servicio-idioma';
@Component({
  imports: [
    FormsModule,
    NgTemplateOutlet,
    FormularioCamposComponent,
    EstadoPaginaComponent,
    NavegacionMascotaComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
  ],
  styles: `
    .selector-nuevo-calendario {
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
    .menu-nuevo-calendario {
      position: absolute;
      bottom: calc(100% + 10px);
      right: 0;
      min-width: 190px;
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
    .menu-nuevo-calendario button {
      width: 100%;
      justify-content: flex-start;
      border: 0;
    }
    @media (min-width: 768px) {
      .selector-nuevo-calendario {
        right: 24px;
        bottom: 24px;
      }
    }
  `,
  template: `
    <app-navegacion-mascota
      [mascotaId]="mascotaId"
      activa="calendario"
      [ocupado]="ocupado()"
      [permitirTodas]="true"
      (cambio)="mascotaId = $event; consultar()"
    />
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Calendario de cuidados' | traducir }}</h1>
      </div>
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    <div class="pestanas barra-vista-calendario">
      <button
        class="boton"
        [class.primario]="vista() === 'agenda'"
        [disabled]="ocupado()"
        (click)="verAgenda()"
      >
        {{ 'Agenda' | traducir }}</button
      ><button
        class="boton"
        [class.primario]="vista() === 'mes'"
        [disabled]="ocupado()"
        (click)="verMes()"
      >
        {{ 'Mes' | traducir }}</button
      ><button
        type="button"
        class="boton"
        [class.primario]="verFuturos()"
        [attr.aria-pressed]="verFuturos()"
        (click)="verFuturos.set(!verFuturos())"
      >
        {{ 'Ver futuros' | traducir }}</button
      ><button
        type="button"
        class="boton boton-filtros-movil"
        [attr.aria-expanded]="filtrosAbiertos()"
        (click)="filtrosAbiertos.set(!filtrosAbiertos())"
      >
        {{ 'Filtros' | traducir }} {{ filtrosAbiertos() ? '▲' : '▼' }}
      </button>
    </div>
    <div class="panel-filtros-calendario" [class.abierto]="filtrosAbiertos()">
      <div class="filtros filtros-calendario">
        <label
          >{{ 'Tipo de cuidado' | traducir
          }}<select [(ngModel)]="tipo" (ngModelChange)="consultar()">
            <option value="">{{ 'Todos los cuidados' | traducir }}</option>
            @for (t of tipos; track t) {
              <option [value]="t">{{ t | traducir }}</option>
            }
          </select></label
        ><label
          >{{ 'Desde' | traducir
          }}<input type="date" [(ngModel)]="desde" (ngModelChange)="consultar()" /></label
        ><label
          >{{ 'Hasta' | traducir
          }}<input type="date" [(ngModel)]="hasta" (ngModelChange)="consultar()"
        /></label>
      </div>
      <div class="pestanas">
        <button class="boton" [disabled]="ocupado() || !visibles().length" (click)="exportar()">
          {{ 'Exportar agenda (CSV)' | traducir }}</button
        ><label class="check"
          ><input
            type="checkbox"
            [(ngModel)]="incluirAtrasados"
            [disabled]="ocupado()"
            (ngModelChange)="consultar()"
          />{{ 'Incluir pendientes anteriores' | traducir }}</label
        >
      </div>
    </div>
    @if (limitado()) {
      <p class="ayuda">
        {{ 'Hay demasiados eventos. Reduce el intervalo o filtra por mascota.' | traducir }}
      </p>
    }
    @if (vista() === 'mes') {
      <section class="panel bloque">
        <div class="titulo-seccion">
          <button class="boton" (click)="moverMes(-1)">{{ 'Anterior' | traducir }}</button>
          <h2>{{ mes | fechaLocalizada: 'MMMM y' }}</h2>
          <button class="boton" (click)="moverMes(1)">{{ 'Siguiente' | traducir }}</button>
        </div>
        <div class="calendario-mes">
          @for (d of semana; track d) {
            <strong>{{ d | traducir }}</strong>
          }
          @for (d of diasMes(); track $index) {
            @if (d) {
              <button
                class="celda-dia"
                [class.dia-activo]="diaSeleccionado() === d"
                (click)="diaSeleccionado.set(d)"
              >
                <span>{{ numeroDia(d) }}</span
                ><small>{{
                  numeroEventos(d) ? numeroEventos(d) + ' ' + ('eventos' | traducir) : ''
                }}</small>
              </button>
            } @else {
              <span></span>
            }
          }
        </div>
        <button class="boton bloque" (click)="diaSeleccionado.set('')">
          {{ 'Mostrar todo el intervalo' | traducir }}
        </button>
      </section>
    }
    @if (editando()) {
      <section class="panel bloque">
        <h2>
          {{
            (registroId
              ? 'Editar evento'
              : tipoFormulario === 'citas'
                ? 'Nueva cita'
                : 'Nueva tarea'
            ) | traducir
          }}
        </h2>
        <app-formulario
          [campos]="campos"
          [valores]="valores"
          [ocupado]="ocupado()"
          (cambioCampo)="cambiarCampo($event.clave, $event.valor)"
          (guardar)="guardar($event)"
          (cancelar)="editando.set(false)"
        />
      </section>
    }
    @if (resolviendo()) {
      <section class="panel confirmacion">
        <h2>{{ 'Resolver evento' | traducir }} · {{ resolviendo()!.titulo }}</h2>
        <app-formulario
          [campos]="camposResolucion"
          [valores]="valoresResolucion"
          [ocupado]="ocupado()"
          (guardar)="guardarResolucion($event)"
          (cancelar)="resolviendo.set(null)"
        />
      </section>
    }
    @if (borrando()) {
      <section class="panel confirmacion">
        <h2>{{ 'Eliminar evento' | traducir }}</h2>
        <app-formulario
          [campos]="campoMotivo"
          [valores]="valoresVacios"
          [ocupado]="ocupado()"
          etiquetaGuardar="Eliminar"
          (guardar)="eliminar($event)"
          (cancelar)="borrando.set(null)"
        />
      </section>
    }
    <ng-template #tarjetaEvento let-e>
      <article class="actividad" [class]="'actividad tarjeta-sem-' + semantica(e)">
        <div class="actividad-texto">
          <span class="insignia" [class]="'insignia sem-' + semantica(e)">{{
            e.tipo | traducir
          }}</span
          ><strong>{{ e.titulo }} · {{ e.mascota_nombre }}</strong>
          <small>
            @if (e.instante) {
              {{ e.instante | fechaLocalizada: 'medium' }}
            } @else {
              {{ e.fecha }}
            }
            · {{ e.estado | traducir }}</small
          >
          @if (
            e.datos['responsable_nombre'] ||
            (e.tipo === 'tarea' && (esPendiente(e) || e.estado === 'pendiente_confirmacion'))
          ) {
            <small
              >{{ 'Responsable' | traducir }}:
              {{ e.datos['responsable_nombre'] || ('Sin asignar' | traducir) }}</small
            >
          }
        </div>
        <div class="pestanas" style="margin-left: auto; justify-content: flex-end">
          @if (e.puede_editar && esPendiente(e)) {
            <button class="boton pequeno" (click)="editar(e)">{{ 'Editar' | traducir }}</button>
          }
          @if (e.puede_resolver && (esPendiente(e) || e.estado === 'pendiente_confirmacion')) {
            <button class="boton pequeno primario" (click)="resolver(e)">
              {{
                (e.estado === 'pendiente_confirmacion'
                  ? 'Revisar tarea'
                  : e.tipo === 'reposicion_stock'
                    ? 'Reponer stock'
                    : e.tipo === 'tarea' && !e.puede_editar
                      ? 'Marcar como realizada'
                      : 'Registrar'
                ) | traducir
              }}
            </button>
            @if (e.tipo === 'dosis' || e.tipo === 'cita' || e.tipo === 'tarea') {
              <button
                type="button"
                class="boton pequeno"
                [disabled]="ocupado()"
                (click)="marcarLeido(e)"
              >
                {{ 'Marcar leído' | traducir }}
              </button>
            }
          }
          @if (e.puede_editar) {
            <button class="boton pequeno peligro" (click)="borrando.set(e)">
              {{ 'Eliminar' | traducir }}
            </button>
          }
        </div>
      </article>
    </ng-template>
    @if (!visibles().length) {
      <section class="panel bloque">
        <p class="vacio">{{ 'No hay eventos para este filtro.' | traducir }}</p>
      </section>
    } @else {
      @if (atrasados().length) {
        <section class="panel bloque">
          <h2>{{ 'Atrasado' | traducir }}</h2>
          @for (e of atrasados(); track e.clave) {
            <ng-container *ngTemplateOutlet="tarjetaEvento; context: { $implicit: e }" />
          }
        </section>
      }
      @if (deHoy().length) {
        <section class="panel bloque">
          <h2>{{ 'Hoy' | traducir }}</h2>
          @for (e of deHoy(); track e.clave) {
            <ng-container *ngTemplateOutlet="tarjetaEvento; context: { $implicit: e }" />
          }
        </section>
      }
      @if (proximos().length) {
        <section class="panel bloque">
          <h2>{{ 'Próximos' | traducir }}</h2>
          @for (e of proximos(); track e.clave) {
            <ng-container *ngTemplateOutlet="tarjetaEvento; context: { $implicit: e }" />
          }
        </section>
      }
    }
    @if (tienePropiedad() && !editando() && !resolviendo() && !borrando()) {
      <div class="selector-nuevo-calendario">
        @if (selectorNuevo()) {
          <div class="menu-nuevo-calendario" role="menu">
            <button
              type="button"
              role="menuitem"
              class="boton"
              (click)="selectorNuevo.set(false); nuevo('citas')"
            >
              {{ 'Nueva cita' | traducir }}
            </button>
            <button
              type="button"
              role="menuitem"
              class="boton"
              (click)="selectorNuevo.set(false); nuevo('tareas')"
            >
              {{ 'Nueva tarea' | traducir }}
            </button>
          </div>
        }
        <button
          type="button"
          class="boton primario fab-anadir"
          [attr.aria-label]="'Nuevo registro' | traducir"
          [attr.aria-expanded]="selectorNuevo()"
          (click)="selectorNuevo.set(!selectorNuevo())"
        >
          <span aria-hidden="true">{{ selectorNuevo() ? '×' : '+' }}</span>
        </button>
      </div>
    }
  `,
})
export class CalendarioComponent extends PaginaApi implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly idioma = inject(ServicioIdioma);
  readonly eventos = signal<Evento[]>([]);
  readonly limitado = signal(false);
  readonly vista = signal('agenda');
  readonly verFuturos = signal(false);
  readonly filtrosAbiertos = signal(false);
  readonly diaSeleccionado = signal('');
  readonly visibles = computed(() => {
    const hoy = fechaLocal();
    return this.eventos().filter(
      (e) =>
        e.estado !== 'leida' &&
        (this.verFuturos() || this.vista() === 'mes' || e.fecha <= hoy) &&
        (!this.diaSeleccionado() || e.fecha === this.diaSeleccionado()),
    );
  });
  readonly atrasados = computed(() => {
    const hoy = fechaLocal();
    return this.visibles().filter(
      (e) => e.estado === 'atrasada' || (e.fecha < hoy && this.esPendiente(e)),
    );
  });
  readonly deHoy = computed(() => {
    const hoy = fechaLocal();
    const idsAtrasados = new Set(this.atrasados().map((e) => e.clave));
    return this.visibles().filter((e) => !idsAtrasados.has(e.clave) && e.fecha === hoy);
  });
  readonly proximos = computed(() => {
    const hoy = fechaLocal();
    const idsAtrasados = new Set(this.atrasados().map((e) => e.clave));
    return this.visibles().filter((e) => !idsAtrasados.has(e.clave) && e.fecha > hoy);
  });
  readonly editando = signal(false);
  readonly selectorNuevo = signal(false);
  readonly resolviendo = signal<Evento | null>(null);
  readonly borrando = signal<Evento | null>(null);
  mascotaId = 0;
  tipo = '';
  desde = fechaLocal();
  hasta = sumarDias(fechaLocal(), 30);
  incluirAtrasados = true;
  mes = new Date();
  readonly tipos = ['cita', 'tarea', 'vacuna', 'desparasitacion', 'dosis', 'reposicion_stock'];
  readonly semana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  private rangoAgenda = [this.desde, this.hasta];
  tipoFormulario = 'citas';
  registroId = 0;
  mascotaFormulario = 0;
  campos: Campo[] = [];
  valores: DatosFormulario = {};
  camposResolucion: Campo[] = [];
  valoresResolucion: DatosFormulario = {};
  readonly valoresVacios = {};
  readonly campoMotivo: Campo[] = [
    { clave: 'motivo', etiqueta: 'Motivo', tipo: 'textarea', requerido: true, max: 1000 },
  ];
  ngOnInit() {
    const id = Number(this.ruta.snapshot.queryParamMap.get('mascota'));
    this.mascotaId = this.app.mascotas().some((m) => m.id === id) ? id : 0;
    this.consultar();
  }
  exportar() {
    descargarAgenda(this.visibles(), (texto) => this.idioma.traducir(texto));
  }
  consultar() {
    void this.ejecutar(() => this.cargar());
  }
  async cargar() {
    if (!this.desde || !this.hasta || this.desde > this.hasta) {
      this.eventos.set([]);
      this.error.set('Selecciona un intervalo de fechas válido.');
      return;
    }
    if (!this.app.conectado()) {
      this.eventos.set([]);
      return;
    }
    const q = new URLSearchParams({
      desde: this.desde,
      hasta: this.hasta,
      incluir_atrasados: this.incluirAtrasados ? '1' : '0',
      zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    if (this.mascotaId) q.set('mascota_id', String(this.mascotaId));
    if (this.tipo) q.set('tipo', this.tipo);
    const r = await this.api.get<{ eventos: Evento[]; limitado: boolean }>('calendario?' + q);
    this.eventos.set(r.eventos);
    this.limitado.set(r.limitado);
  }
  verMes() {
    if (this.vista() === 'mes') return;
    this.rangoAgenda = [this.desde, this.hasta];
    this.vista.set('mes');
    this.mes = new Date((this.desde || fechaLocal()) + 'T12:00:00');
    this.rangoMes();
  }
  verAgenda() {
    if (this.vista() === 'agenda') return;
    this.vista.set('agenda');
    [this.desde, this.hasta] = this.rangoAgenda;
    this.diaSeleccionado.set('');
    this.consultar();
  }
  moverMes(n: number) {
    this.mes = new Date(this.mes.getFullYear(), this.mes.getMonth() + n, 1);
    this.rangoMes();
  }
  rangoMes() {
    this.desde = fechaLocal(new Date(this.mes.getFullYear(), this.mes.getMonth(), 1));
    this.hasta = fechaLocal(new Date(this.mes.getFullYear(), this.mes.getMonth() + 1, 0));
    this.diaSeleccionado.set('');
    this.consultar();
  }
  diasMes() {
    const inicio = new Date(this.mes.getFullYear(), this.mes.getMonth(), 1);
    const total = new Date(this.mes.getFullYear(), this.mes.getMonth() + 1, 0).getDate();
    return [
      ...Array((inicio.getDay() + 6) % 7).fill(''),
      ...Array.from({ length: total }, (_, i) =>
        fechaLocal(new Date(this.mes.getFullYear(), this.mes.getMonth(), i + 1)),
      ),
    ];
  }
  numeroDia(d: string) {
    return Number(d.slice(-2));
  }
  numeroEventos(d: string) {
    return this.eventos().filter((e) => e.fecha === d).length;
  }
  semantica(e: Evento) {
    if (e.tipo === 'reposicion_stock' || e.estado === 'atrasada') return 'emergencia';
    if (e.tipo === 'dosis' || e.tipo === 'desparasitacion') return 'tratamientos';
    if (e.tipo === 'vacuna' || (e.tipo as string) === 'consulta') return 'historial';
    return 'agenda';
  }
  esPendiente(e: Evento) {
    return ['pendiente', 'programada', 'atrasada'].includes(e.estado);
  }
  tienePropiedad() {
    return this.app.mascotas().some((m) => m.permiso === 'propietario');
  }
  configurar(tipo: string, personas: Colaborador[] = []) {
    this.campos = [
      {
        clave: 'mascota_id',
        etiqueta: 'Mascota',
        tipo: 'select',
        requerido: true,
        limpiarAlCambiar: ['responsable_id'],
        opciones: this.app
          .mascotas()
          .filter((m) => m.permiso === 'propietario')
          .map((m) => ({ valor: m.id, etiqueta: m.nombre })),
      },
      { clave: 'titulo', etiqueta: 'Título', requerido: true, max: 150 },
      {
        clave: tipo === 'citas' ? 'fecha_hora_inicio' : 'fecha_hora_programada',
        etiqueta: 'Fecha y hora',
        tipo: 'datetime-local',
        requerido: true,
      },
      { clave: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
      ...(tipo === 'citas'
        ? [{ clave: 'lugar', etiqueta: 'Lugar', max: 200 } as Campo]
        : [
            {
              clave: 'responsable_id',
              etiqueta: 'Responsable (opcional)',
              tipo: 'select',
              opciones: personas.map((c) => ({ valor: c.usuario_id, etiqueta: c.nombre })),
              ayuda: 'Solo aparecen las personas con permiso para marcar tareas como realizadas.',
            } as Campo,
          ]),
    ].filter((c) => !this.registroId || c.clave !== 'mascota_id') as Campo[];
  }
  nuevo(tipo: string) {
    this.tipoFormulario = tipo;
    this.registroId = 0;
    this.mascotaFormulario =
      this.app.mascotas().find((m) => m.id === this.mascotaId && m.permiso === 'propietario')?.id ??
      this.app.mascotas().find((m) => m.permiso === 'propietario')?.id ??
      0;
    this.configurar(tipo);
    this.valores = {
      mascota_id: this.mascotaFormulario || null,
      fecha_hora_inicio: instanteLocal(),
      fecha_hora_programada: instanteLocal(),
    };
    this.editando.set(true);
    if (tipo === 'tareas') this.cargarResponsables(this.mascotaFormulario);
  }
  editar(e: Evento) {
    this.tipoFormulario = e.tipo === 'cita' ? 'citas' : 'tareas';
    this.registroId = e.id;
    this.mascotaFormulario = e.mascota_id;
    this.configurar(this.tipoFormulario);
    this.valores = {
      ...formularioDe(e.datos),
      fecha_hora_inicio: instanteLocal(e.instante),
      fecha_hora_programada: instanteLocal(e.instante),
    };
    this.editando.set(true);
    if (this.tipoFormulario === 'tareas') this.cargarResponsables(e.mascota_id);
  }
  cambiarCampo(clave: string, valor: unknown) {
    if (clave === 'mascota_id' && this.tipoFormulario === 'tareas')
      this.cargarResponsables(Number(valor));
  }
  cargarResponsables(id: number) {
    if (!id) {
      this.configurar('tareas');
      return;
    }
    void this.ejecutar(async () => {
      const p = await this.api.get<{ propietario: Colaborador; colaboradores: Colaborador[] }>(
        `mascotas/${id}/colaboradores`,
      );
      this.configurar('tareas', [
        p.propietario,
        ...p.colaboradores.filter((c) => c.permisos?.includes('agenda')),
      ]);
    });
  }
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      const id = this.registroId ? this.mascotaFormulario : Number(datos['mascota_id']);
      const campo = this.tipoFormulario === 'citas' ? 'fecha_hora_inicio' : 'fecha_hora_programada';
      await this.api.enviar(
        this.registroId ? 'PATCH' : 'POST',
        `mascotas/${id}/agenda/${this.tipoFormulario}${this.registroId ? '/' + this.registroId : ''}`,
        { ...datos, [campo]: instanteUtc(datos[campo]) },
      );
      this.editando.set(false);
      await this.cargar();
    }, 'Evento guardado.');
  }
  resolver(e: Evento) {
    if (e.tipo === 'vacuna' || e.tipo === 'desparasitacion') {
      void this.router.navigate(['/historial'], {
        queryParams: {
          mascota: e.mascota_id,
          tipo: e.tipo === 'vacuna' ? 'vacunas' : 'desparasitaciones',
          siguiente: e.id,
        },
      });
      return;
    }
    if (e.tipo === 'dosis') {
      void this.router.navigate(['/tratamientos'], {
        queryParams: { mascota: e.mascota_id, tratamiento: e.id, fecha: e.fecha, dosis: e.clave },
      });
      return;
    }
    if (e.tipo === 'reposicion_stock') {
      void this.router.navigate(['/tratamientos'], {
        queryParams: { mascota: e.mascota_id, tratamiento: e.id, stock: '1' },
      });
      return;
    }
    this.resolviendo.set(e);
    const estados =
      e.tipo === 'cita'
        ? ['realizada', 'cancelada']
        : e.estado === 'pendiente_confirmacion'
          ? ['completada', 'pendiente', 'cancelada']
          : e.puede_editar
            ? ['completada', 'cancelada']
            : ['completada'];
    this.valoresResolucion = { estado: estados[0] };
    this.camposResolucion = [
      {
        clave: 'estado',
        etiqueta: 'Resultado',
        tipo: 'select',
        requerido: true,
        opciones: estados.map((valor) => ({
          valor,
          etiqueta:
            e.estado === 'pendiente_confirmacion'
              ? valor === 'completada'
                ? 'Confirmar tarea'
                : valor === 'pendiente'
                  ? 'Reabrir tarea'
                  : valor
              : !e.puede_editar && e.tipo === 'tarea'
                ? 'Solicitar confirmación'
                : valor,
        })),
      },
    ];
    if (e.tipo === 'cita')
      void this.ejecutar(async () => {
        const registros = await this.api.get<RegistroSanitario[]>(
          `mascotas/${e.mascota_id}/historial?tipo=consultas`,
        );
        this.camposResolucion = [
          ...this.camposResolucion,
          {
            clave: 'consulta_veterinaria_id',
            etiqueta: 'Vincular a una consulta (opcional)',
            tipo: 'select',
            opciones: registros.map((r) => ({ valor: r.id, etiqueta: `${r.fecha} · ${r.titulo}` })),
          },
        ];
      });
  }
  marcarLeido(e: Evento) {
    void this.ejecutar(async () => {
      if (e.tipo === 'dosis') {
        await this.api.enviar('POST', `mascotas/${e.mascota_id}/tratamientos/${e.id}/dosis`, {
          estado: 'leida',
          motivo_omision: 'No administrada (leída)',
          version_tratamiento_id: e.datos['version_tratamiento_id'],
          fecha_hora_programada: e.datos['fecha_hora_programada'] ?? e.instante,
        });
      } else if (e.tipo === 'cita' || e.tipo === 'tarea') {
        await this.api.enviar(
          'POST',
          `mascotas/${e.mascota_id}/agenda/${e.tipo === 'cita' ? 'citas' : 'tareas'}/${e.id}/resolver`,
          { estado: e.tipo === 'cita' ? 'realizada' : 'completada' },
        );
      }
      await this.cargar();
    }, 'Marcado como leído.');
  }
  guardarResolucion(d: DatosFormulario) {
    const e = this.resolviendo()!;
    void this.ejecutar(async () => {
      await this.api.enviar(
        'POST',
        `mascotas/${e.mascota_id}/agenda/${e.tipo === 'cita' ? 'citas' : 'tareas'}/${e.id}/resolver`,
        d,
      );
      this.resolviendo.set(null);
      await this.cargar();
    }, 'Evento actualizado.');
  }
  eliminar(d: DatosFormulario) {
    const e = this.borrando()!;
    void this.ejecutar(async () => {
      await this.api.enviar(
        'DELETE',
        `mascotas/${e.mascota_id}/agenda/${e.tipo === 'cita' ? 'citas' : 'tareas'}/${e.id}`,
        d,
      );
      this.borrando.set(null);
      await this.cargar();
    }, 'Evento eliminado.');
  }
}
