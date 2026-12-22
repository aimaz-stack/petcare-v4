import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnInit,
  PendingTasks,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ServicioIdioma } from '../../core/services/servicio-idioma';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { GraficoComponent } from '../../shared/components/grafico.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import {
  DatosFormulario,
  Dosis,
  Evento,
  fechaLocal,
  formularioDe,
  instanteLocal,
  instanteUtc,
  RegistroSanitario,
  Tratamiento,
} from '../../shared/models/api';
import { etiquetaDia, intervalos, sumarDias } from '../../shared/models/estadisticas';
import {
  AnimalRefugio,
  CuidadorRefugio,
  EstadoRefugio,
  estadosRefugio,
  PermisoRefugio,
  permisosRefugio,
  presenteEn,
  VistaRefugio,
} from '../../shared/models/refugio';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { camposDosis, camposTratamiento } from '../treatments/campos-tratamiento';
import { camposHistorial } from '../veterinary-history/campos-historial';
import { camposCatalogos, camposMascota, normalizarMascota } from '../pets/campos-mascota';
import {
  AltaCatalogo,
  AltaCatalogoComponent,
} from '../../shared/components/alta-catalogo.component';
import { StockTratamientoComponent } from '../treatments/stock-tratamiento.component';

type Pestana = 'dashboard' | 'animales' | 'agenda' | 'equipo';
type Accion =
  | 'alta'
  | 'ficha'
  | 'movimiento'
  | 'estado'
  | 'consulta'
  | 'cita'
  | 'tratamiento'
  | 'dosis'
  | 'cerrar'
  | 'resolverCita';
const campoEstado: Campo = {
  clave: 'estado',
  etiqueta: 'Estado de cuidado',
  tipo: 'select',
  requerido: true,
  opciones: estadosRefugio.map((e) => ({ valor: e.clave, etiqueta: e.etiqueta })),
};
const campoFecha: Campo = { clave: 'fecha', etiqueta: 'Fecha', tipo: 'date', requerido: true };
const campoMotivo: Campo = { clave: 'motivo', etiqueta: 'Motivo', requerido: true, max: 500 };

@Component({
  imports: [
    FormsModule,
    RouterLink,
    EstadoPaginaComponent,
    FormularioCamposComponent,
    GraficoComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
    AltaCatalogoComponent,
    StockTratamientoComponent,
  ],
  templateUrl: './refugio.component.html',
})
export class RefugioComponent extends PaginaApi implements OnInit {
  private readonly idioma = inject(ServicioIdioma);
  private readonly ruta = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly tareasPendientes = inject(PendingTasks);
  private readonly encabezadoFormulario =
    viewChild<ElementRef<HTMLElement>>('encabezadoFormulario');
  private readonly formularioOperacion =
    viewChild<FormularioCamposComponent>('formularioOperacion');
  readonly hoy = fechaLocal();
  readonly vista = signal<VistaRefugio | null>(null);
  readonly pestana = signal<Pestana>('dashboard');
  readonly pestanas = [
    { clave: 'dashboard', etiqueta: 'Dashboard' },
    { clave: 'animales', etiqueta: 'Animales' },
    { clave: 'agenda', etiqueta: 'Agenda sanitaria' },
    { clave: 'equipo', etiqueta: 'Cuidadores' },
  ] as const;
  readonly estados = estadosRefugio;
  readonly permisosEquipo = permisosRefugio;
  readonly presente = presenteEn;
  readonly periodo = signal(30);
  readonly desde = computed(() => sumarDias(this.hoy, 1 - this.periodo()));
  readonly especieDashboard = signal(0);
  readonly estadoDashboard = signal('');
  readonly filtroNombre = signal('');
  readonly filtroEspecie = signal(0);
  readonly filtroEstado = signal('');
  readonly filtroPresencia = signal('activos');
  readonly soloAdopciones = signal(false);
  readonly pagina = signal(1);
  readonly anterior = (p: number) => p - 1;
  readonly siguiente = (p: number) => p + 1;
  readonly animalId = signal<number | null>(null);
  readonly animales = computed(() => this.vista()?.animales ?? []);
  readonly animal = computed(() => this.animales().find((a) => a.mascota.id === this.animalId()));
  readonly filtrados = computed(() =>
    this.animales()
      .filter(
        (a) =>
          (!this.filtroNombre().trim() ||
            a.mascota.nombre.toLowerCase().includes(this.filtroNombre().trim().toLowerCase())) &&
          (!this.filtroEspecie() || a.mascota.especie_id === this.filtroEspecie()) &&
          (!this.filtroEstado() || a.estado === this.filtroEstado()) &&
          (this.filtroPresencia() === 'todos' ||
            presenteEn(a) === (this.filtroPresencia() === 'activos')) &&
          (this.filtroPresencia() !== 'archivo' ||
            !this.soloAdopciones() ||
            a.movimientos.at(-1)?.adopcion),
      )
      .sort((a, b) => a.mascota.nombre.localeCompare(b.mascota.nombre)),
  );
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / 12)));
  readonly visibles = computed(() =>
    this.filtrados().slice((this.pagina() - 1) * 12, this.pagina() * 12),
  );
  readonly ambitoDashboard = computed(() =>
    this.animales().filter(
      (a) =>
        (!this.especieDashboard() || a.mascota.especie_id === this.especieDashboard()) &&
        (!this.estadoDashboard() || a.estado === this.estadoDashboard()),
    ),
  );
  readonly donut = computed(() =>
    this.estados.map((e) => ({
      etiqueta: this.idioma.traducir(e.etiqueta),
      valores: [this.ambitoDashboard().filter((a) => a.estado === e.clave && presenteEn(a)).length],
    })),
  );
  readonly activosDashboard = computed(() =>
    this.donut().reduce((suma, f) => suma + f.valores[0], 0),
  );
  readonly barras = computed(() => {
    const movimientos = this.ambitoDashboard().flatMap((a) => a.movimientos);
    return intervalos(this.desde(), this.periodo()).map(({ inicio, fin }) => ({
      etiqueta: `${etiquetaDia(inicio)} – ${etiquetaDia(fin)}`,
      valores: ['entrada', 'salida'].map(
        (tipo) =>
          movimientos.filter((m) => m.tipo === tipo && m.fecha >= inicio && m.fecha <= fin).length,
      ),
    }));
  });
  readonly linea = computed(() => {
    const animales = this.ambitoDashboard();
    return animales.length
      ? intervalos(this.desde(), this.periodo()).map(({ fin }) => ({
          etiqueta: etiquetaDia(fin),
          valores: [animales.filter((a) => presenteEn(a, fin)).length],
        }))
      : [];
  });

  readonly historial = signal<RegistroSanitario[]>([]);
  readonly tratamientos = signal<Tratamiento[]>([]);
  readonly tratamientoId = signal(0);
  readonly stockObjetivo = signal(0);
  readonly altaCatalogo = signal<AltaCatalogo | null>(null);
  readonly dosis = signal<Dosis[]>([]);
  dosisDesde = sumarDias(this.hoy, -3);
  dosisHasta = sumarDias(this.hoy, 7);
  readonly agenda = signal<Evento[]>([]);
  readonly agendaLimitada = signal(false);
  agendaDesde = this.hoy;
  agendaHasta = sumarDias(this.hoy, 7);
  readonly agendaAnimal = signal(0);
  readonly agendaTipo = signal('');

  readonly accion = signal<Accion | null>(null);
  campos: Campo[] = [];
  valores: DatosFormulario = {};
  tituloFormulario = '';
  private rutaFormulario = '';
  private metodoFormulario: 'POST' | 'PATCH' = 'POST';

  readonly cuidadores = signal<CuidadorRefugio[]>([]);
  readonly invitacionEquipo = signal<{ correo: string; codigo: string; caduca_en: string } | null>(
    null,
  );
  readonly camposUnirse: Campo[] = [
    { clave: 'codigo_refugio', etiqueta: 'Código de invitación', requerido: true, max: 30 },
  ];
  readonly editandoCuidador = signal(false);
  readonly cuidadorId = signal(0);
  readonly revocando = signal<CuidadorRefugio | null>(null);
  readonly correo = signal('');
  readonly alcanceCompleto = signal(false);
  readonly asignaciones = signal<number[]>([]);
  readonly capacidades = signal<PermisoRefugio[]>([]);
  readonly buscarAsignacion = signal('');
  readonly asignables = computed(() =>
    this.animales().filter((a) =>
      a.mascota.nombre.toLowerCase().includes(this.buscarAsignacion().trim().toLowerCase()),
    ),
  );

  ngOnInit() {
    const id = Number(this.ruta.snapshot.queryParamMap.get('animal'));
    this.tareasPendientes.run(() =>
      this.ejecutar(async () => {
        const vista = await this.api.get<VistaRefugio>('refugio');
        const a = vista.animales.find((a) => a.mascota.id === id);
        if (a) {
          this.pestana.set('animales');
          this.animalId.set(a.mascota.id);
          this.filtroPresencia.set(presenteEn(a) ? 'activos' : 'archivo');
        }
        this.vista.set(vista);
        if (a) await this.cargarAnimal(a.mascota.id);
      }),
    );
  }
  recargar() {
    void this.ejecutar(() => this.cargarVista());
  }
  unirse(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      await this.api.enviar('POST', 'refugio/unirse', datos);
      await Promise.all([this.cargarVista(), this.app.recargarCatalogos()]);
    }, 'Ya formas parte del refugio.');
  }
  private async cargarVista() {
    this.vista.set(await this.api.get<VistaRefugio>('refugio'));
    this.pagina.update((p) => Math.min(p, this.totalPaginas()));
  }
  puede(p: PermisoRefugio) {
    return this.vista()?.permisos.includes(p) ?? false;
  }
  estadoEtiqueta(estado: EstadoRefugio) {
    return this.estados.find((e) => e.clave === estado)?.etiqueta ?? estado;
  }
  pestanaActiva(p: Pestana | 'salidas') {
    return p === 'salidas'
      ? this.pestana() === 'animales' && this.filtroPresencia() === 'archivo'
      : this.pestana() === p && (p !== 'animales' || this.filtroPresencia() !== 'archivo');
  }
  cambiarPestana(p: Pestana) {
    if (this.ocupado()) return;
    if (p === 'animales') {
      this.verEstancia('activos');
      return;
    }
    this.cancelarOperacion();
    this.error.set('');
    this.aviso.set('');
    this.pestana.set(p);
    if (p === 'agenda') this.cargarAgenda();
    if (p === 'equipo') {
      this.editandoCuidador.set(false);
      this.revocando.set(null);
      void this.ejecutar(() => this.cargarEquipo());
    }
  }
  verEstancia(filtro: 'activos' | 'archivo' | 'todos') {
    this.cerrarAnimal();
    this.pestana.set('animales');
    this.filtroPresencia.set(filtro);
    this.pagina.set(1);
  }

  abrirAnimal(id: number, evento?: Evento) {
    if (this.ocupado()) return;
    this.pestana.set('animales');
    this.animalId.set(id);
    this.cancelarOperacion();
    this.historial.set([]);
    this.tratamientos.set([]);
    this.tratamientoId.set(0);
    this.stockObjetivo.set(evento?.tipo === 'reposicion_stock' ? evento.id : 0);
    this.dosis.set([]);
    this.dosisDesde = evento?.fecha ?? sumarDias(this.hoy, -3);
    this.dosisHasta = evento?.fecha ?? sumarDias(this.hoy, 7);
    void this.ejecutar(async () => {
      await this.cargarAnimal(id);
      if (evento?.tipo === 'dosis') {
        this.tratamientoId.set(evento.id);
        await this.leerDosis();
      }
    });
  }
  cerrarAnimal() {
    this.animalId.set(null);
    this.cancelarOperacion();
    this.error.set('');
  }
  private async cargarAnimal(id: number) {
    const ruta = `refugio/animales/${id}`;
    const [historial, tratamientos] = await Promise.all([
      this.api.get<RegistroSanitario[]>(`${ruta}/historial`),
      this.api.get<Tratamiento[]>(`${ruta}/tratamientos`),
    ]);
    this.historial.set(historial);
    this.tratamientos.set(tratamientos);
  }
  cargarAgenda() {
    void this.ejecutar(() => this.leerAgenda());
  }
  private async leerAgenda() {
    const q = new URLSearchParams({
      desde: this.agendaDesde,
      hasta: this.agendaHasta,
      zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    });
    if (this.agendaAnimal()) q.set('mascota_id', String(this.agendaAnimal()));
    if (this.agendaTipo()) q.set('tipo', this.agendaTipo());
    const r = await this.api.get<{ eventos: Evento[]; limitado: boolean }>(`refugio/agenda?${q}`);
    this.agenda.set(r.eventos);
    this.agendaLimitada.set(r.limitado);
  }
  verDosis(id: number) {
    this.accion.set(null);
    this.tratamientoId.set(id);
    this.dosis.set([]);
    this.cargarDosis();
  }
  cargarDosis() {
    void this.ejecutar(() => this.leerDosis());
  }
  private async leerDosis() {
    const q = new URLSearchParams({ desde: this.dosisDesde, hasta: this.dosisHasta });
    this.dosis.set(
      await this.api.get<Dosis[]>(
        `refugio/animales/${this.animalId()}/tratamientos/${this.tratamientoId()}/dosis?${q}`,
      ),
    );
  }

  private preparar(
    accion: Accion,
    titulo: string,
    ruta: string,
    campos: Campo[],
    valores: DatosFormulario,
    metodo: 'POST' | 'PATCH' = 'POST',
  ) {
    if (this.ocupado()) return;
    this.error.set('');
    this.aviso.set('');
    this.altaCatalogo.set(null);
    this.tituloFormulario = titulo;
    this.rutaFormulario = ruta;
    this.campos = campos;
    this.valores = valores;
    this.metodoFormulario = metodo;
    this.accion.set(accion);
    afterNextRender(() => this.encabezadoFormulario()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
  nuevaEntrada() {
    this.preparar('alta', 'Registrar entrada', 'refugio/animales', this.camposEntrada(), {
      fecha: this.hoy,
      estado: 'ingreso',
    });
  }
  editarFicha(animal: AnimalRefugio) {
    this.preparar(
      'ficha',
      'Editar ficha',
      `refugio/animales/${animal.mascota.id}`,
      this.camposFicha(),
      formularioDe(animal.mascota),
      'PATCH',
    );
  }
  private camposFicha() {
    return camposMascota(this.app.especies(), this.app.razas());
  }
  private camposEntrada(): Campo[] {
    return [
      { clave: 'nombre', etiqueta: 'Nombre', requerido: true, max: 30 },
      ...camposCatalogos(this.app.especies(), this.app.razas()),
      campoEstado,
      campoFecha,
      { clave: 'procedencia_destino', etiqueta: 'Procedencia', requerido: true, max: 200 },
      campoMotivo,
      { clave: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea' },
    ];
  }
  abrirCatalogo(e: { clave: string; datos: DatosFormulario }) {
    this.altaCatalogo.set(
      e.clave === 'especie_id'
        ? { tipo: 'especies' }
        : e.clave === 'raza_id'
          ? { tipo: 'razas', especie: Number(e.datos['especie_id']) }
          : { tipo: 'medicamentos' },
    );
  }
  seleccionarCatalogo(id: number) {
    const tipo = this.altaCatalogo()?.tipo;
    this.formularioOperacion()?.cambiarCampo(
      tipo === 'especies' ? 'especie_id' : tipo === 'razas' ? 'raza_id' : 'medicamento_id',
      id,
    );
    this.campos =
      this.accion() === 'alta'
        ? this.camposEntrada()
        : this.accion() === 'ficha'
          ? this.camposFicha()
          : camposTratamiento(this.metodoFormulario === 'PATCH', this.app.medicamentos());
    this.altaCatalogo.set(null);
  }
  cancelarOperacion() {
    this.accion.set(null);
    this.altaCatalogo.set(null);
  }
  movimiento(animal: AnimalRefugio) {
    const activo = presenteEn(animal);
    this.preparar(
      'movimiento',
      activo ? 'Registrar salida' : 'Registrar reingreso',
      `refugio/animales/${animal.mascota.id}/movimientos`,
      [
        campoFecha,
        {
          clave: 'procedencia_destino',
          etiqueta: activo ? 'Destino' : 'Procedencia',
          requerido: true,
          max: 200,
        },
        campoMotivo,
        ...(activo
          ? [
              { clave: 'adopcion', etiqueta: 'Salida por adopción', tipo: 'checkbox' } as Campo,
              {
                clave: 'cerrar_cuidados',
                etiqueta: 'Finalizar sus tratamientos y cancelar sus citas pendientes',
                tipo: 'checkbox',
                ayuda: 'El documento de salida conserva los tratamientos que tenía en curso.',
              } as Campo,
            ]
          : [campoEstado]),
      ],
      {
        fecha: this.hoy,
        tipo: activo ? 'salida' : 'entrada',
        estado: 'ingreso',
        cerrar_cuidados: activo,
      },
    );
  }
  cambiarEstado(animal: AnimalRefugio) {
    this.preparar(
      'estado',
      'Cambiar estado de cuidado',
      `refugio/animales/${animal.mascota.id}/estado`,
      [campoEstado],
      { estado: animal.estado },
      'PATCH',
    );
  }
  consulta() {
    this.preparar(
      'consulta',
      'Registrar consulta',
      `refugio/animales/${this.animalId()}/historial/consultas`,
      camposHistorial('consultas'),
      { fecha_consulta: this.hoy },
    );
  }
  cita() {
    this.preparar(
      'cita',
      'Programar cita',
      `refugio/animales/${this.animalId()}/agenda/citas`,
      [
        { clave: 'titulo', etiqueta: 'Título', requerido: true, max: 150 },
        {
          clave: 'fecha_hora_inicio',
          etiqueta: 'Fecha y hora',
          tipo: 'datetime-local',
          requerido: true,
        },
        { clave: 'lugar', etiqueta: 'Lugar', max: 200 },
        { clave: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
      ],
      { fecha_hora_inicio: instanteLocal() },
    );
  }
  resolverCita(e: Evento) {
    this.preparar(
      'resolverCita',
      'Resolver cita',
      `refugio/animales/${e.mascota_id}/agenda/citas/${e.id}/resolver`,
      [
        {
          clave: 'estado',
          etiqueta: 'Resultado',
          tipo: 'select',
          requerido: true,
          opciones: ['realizada', 'cancelada'].map((valor) => ({ valor, etiqueta: valor })),
        },
      ],
      { estado: 'realizada' },
    );
  }
  tratamiento(t?: Tratamiento) {
    const ruta = `refugio/animales/${this.animalId()}/tratamientos`;
    this.preparar(
      'tratamiento',
      t ? 'Cambiar pauta' : 'Nuevo tratamiento',
      t ? `${ruta}/${t.id}` : ruta,
      camposTratamiento(Boolean(t), this.app.medicamentos()),
      t
        ? {
            ...formularioDe(t.version_actual),
            nombre: t.nombre,
            tipo: t.tipo,
            medicamento_id: t.medicamento_id ?? null,
          }
        : {
            tipo: 'cuidado',
            fecha_inicio: this.hoy,
            tipo_frecuencia: 'diaria',
            horarios: ['09:00'],
            dias_semana: [],
            hora_inicio: '09:00',
          },
      t ? 'PATCH' : 'POST',
    );
  }
  actualizarStock(t: Tratamiento) {
    this.tratamientos.update((ts) => ts.map((a) => (a.id === t.id ? t : a)));
  }
  cerrarTratamiento(t: Tratamiento) {
    this.preparar(
      'cerrar',
      'Cerrar tratamiento',
      `refugio/animales/${this.animalId()}/tratamientos/${t.id}/cerrar`,
      [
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
        campoMotivo,
      ],
      { estado: 'finalizado' },
    );
  }
  registrarDosis(d: Dosis) {
    this.preparar(
      'dosis',
      'Registrar dosis',
      `refugio/animales/${this.animalId()}/tratamientos/${d.tratamiento_id}/dosis`,
      camposDosis,
      {
        estado: 'administrada',
        fecha_hora_real: instanteLocal(),
        cantidad_real: d.cantidad,
        unidad_real: d.unidad,
        version_tratamiento_id: d.version_tratamiento_id,
        fecha_hora_programada: d.fecha_hora_programada,
      },
    );
  }
  guardar(datos: DatosFormulario) {
    const accion = this.accion();
    if (!accion) return;
    void this.ejecutar(async () => {
      const d = accion === 'ficha' ? normalizarMascota(datos) : { ...datos };
      if (accion === 'tratamiento')
        d['zona_horaria'] = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      if (accion === 'tratamiento' && d['tipo_frecuencia'] === 'unica')
        d['fecha_fin'] = d['fecha_inicio'];
      if (accion === 'cita') d['fecha_hora_inicio'] = instanteUtc(d['fecha_hora_inicio']);
      if (accion === 'dosis')
        d['fecha_hora_real'] =
          d['estado'] === 'administrada' ? instanteUtc(d['fecha_hora_real']) : null;
      const resultado = await this.api.enviar<AnimalRefugio>(
        this.metodoFormulario,
        this.rutaFormulario,
        d,
      );
      this.accion.set(null);
      if (accion === 'alta') {
        this.animalId.set(resultado.mascota.id);
        this.filtroPresencia.set('activos');
      }
      if (accion === 'movimiento')
        this.filtroPresencia.set(d['tipo'] === 'salida' ? 'archivo' : 'activos');
      await this.cargarVista();
      const id = this.animalId();
      if (this.pestana() === 'agenda') await this.leerAgenda();
      if (this.pestana() === 'animales' && id) {
        await this.cargarAnimal(id);
        if (this.tratamientoId()) await this.leerDosis();
      }
    }, 'Cambios guardados.');
  }

  private async cargarEquipo() {
    this.cuidadores.set(await this.api.get<CuidadorRefugio[]>('refugio/cuidadores'));
  }
  editarCuidador(c?: CuidadorRefugio) {
    this.revocando.set(null);
    this.cuidadorId.set(c?.usuario_id ?? 0);
    this.correo.set(c?.correo ?? '');
    this.invitacionEquipo.set(null);
    this.alcanceCompleto.set(c?.todos ?? !this.animales().length);
    this.asignaciones.set(c?.animal_ids ?? []);
    this.capacidades.set(c?.permisos ?? []);
    this.buscarAsignacion.set('');
    this.editandoCuidador.set(true);
  }
  marcarAnimal(id: number) {
    this.asignaciones.update((ids) =>
      ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id],
    );
  }
  marcarCapacidad(p: PermisoRefugio) {
    this.capacidades.update((ps) => (ps.includes(p) ? ps.filter((n) => n !== p) : [...ps, p]));
  }
  guardarCuidador() {
    const id = this.cuidadorId();
    const datos = {
      correo: this.correo().trim(),
      todos: this.alcanceCompleto(),
      animal_ids: this.asignaciones(),
      permisos: this.capacidades(),
    };
    void this.ejecutar(
      async () => {
        if (id) {
          await this.api.enviar('PATCH', `refugio/cuidadores/${id}`, datos);
          await this.cargarEquipo();
        } else {
          const codigo = await this.api.enviar<{ codigo: string; caduca_en: string }>(
            'POST',
            'refugio/invitaciones',
            datos,
          );
          this.invitacionEquipo.set({ ...codigo, correo: datos.correo });
        }
        this.editandoCuidador.set(false);
      },
      id ? 'Permisos actualizados.' : '',
    );
  }
  revocarCuidador(c: CuidadorRefugio) {
    void this.ejecutar(async () => {
      await this.api.enviar('DELETE', `refugio/cuidadores/${c.usuario_id}`);
      this.revocando.set(null);
      await this.cargarEquipo();
    }, 'Acceso retirado.');
  }
}
