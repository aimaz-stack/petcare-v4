import { descargarAgenda } from '../../shared/utils/exportar-agenda';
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
    FormularioCamposComponent,
    EstadoPaginaComponent,
    NavegacionMascotaComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
  ],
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
        <p>{{ 'Una agenda compartida para no perder de vista lo que viene.' | traducir }}</p>
      </div>
      @if (tienePropiedad()) {
        <div class="pestanas">
          <button class="boton" (click)="nuevo('citas')">{{ 'Nueva cita' | traducir }}</button
          ><button class="boton primario" (click)="nuevo('tareas')">
            {{ 'Nueva tarea' | traducir }}
          </button>
        </div>
      }
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    <div class="filtros filtros-calendario">
      <label
        >{{ 'Tipo de cuidado' | traducir
        }}<select [(ngModel)]="tipo" (ngModelChange)="consultar()">
          <option value="">{{ 'Todos los cuidados' | traducir }}</option>
          @for (t of tipos; track t) {
            <option [value]="t">{{ t | traducir }}</option>
          }
        </select></label
      ><label>{{ 'Desde' | traducir }}<input type="date" [(ngModel)]="desde" /></label
      ><label>{{ 'Hasta' | traducir }}<input type="date" [(ngModel)]="hasta" /></label
      ><button class="boton" [disabled]="ocupado()" (click)="consultar()">
        {{ 'Consultar' | traducir }}
      </button>
    </div>
    <div class="pestanas">
      <button class="boton" [disabled]="ocupado() || !visibles().length" (click)="exportar()">
        {{ 'Exportar agenda (CSV)' | traducir }}</button
      ><button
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
      ><label class="check"
        ><input
          type="checkbox"
          [(ngModel)]="incluirAtrasados"
          [disabled]="ocupado()"
          (ngModelChange)="consultar()"
        />{{ 'Incluir pendientes anteriores' | traducir }}</label
      >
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
    <section class="panel bloque">
      @for (e of visibles(); track e.clave) {
        <article class="actividad">
          <div class="actividad-texto">
            <span class="insignia">{{ e.tipo | traducir }}</span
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
          <div class="pestanas">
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
            }
            @if (e.puede_editar) {
              <button class="boton pequeno peligro" (click)="borrando.set(e)">
                {{ 'Eliminar' | traducir }}
              </button>
            }
          </div>
        </article>
      } @empty {
        <p class="vacio">{{ 'No hay eventos para este filtro.' | traducir }}</p>
      }
    </section>
  `,
})
export class CalendarioComponent extends PaginaApi implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly idioma = inject(ServicioIdioma);
  readonly eventos = signal<Evento[]>([]);
  readonly limitado = signal(false);
  readonly vista = signal('agenda');
  readonly diaSeleccionado = signal('');
  readonly visibles = computed(() =>
    this.eventos().filter((e) => !this.diaSeleccionado() || e.fecha === this.diaSeleccionado()),
  );
  readonly editando = signal(false);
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
