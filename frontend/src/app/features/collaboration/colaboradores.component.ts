import { Component, inject, OnInit, signal } from '@angular/core';
import { ServicioIdioma } from '../../core/services/servicio-idioma';
import { FormsModule } from '@angular/forms';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { NavegacionMascotaComponent } from '../../shared/components/navegacion-mascota.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { Codigo, Colaborador, DatosFormulario, Permiso } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { PermisoMascota, permisosMascota } from '../../shared/models/permisos';
import { ActivatedRoute } from '@angular/router';

@Component({
  imports: [
    FormsModule,
    FormularioCamposComponent,
    EstadoPaginaComponent,
    NavegacionMascotaComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
  ],
  styles: `
    .ayuda-permisos {
      margin-bottom: 20px;
    }
  `,
  template: `
    <app-navegacion-mascota
      [mascotaId]="app.mascotaSeleccionada()"
      activa="colaboradores"
      [ocupado]="ocupado()"
      [mostrarAyudaSinMascotas]="true"
      (cambio)="cambiarMascota()"
    />
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Colaboradores' | traducir }}</h1>
      </div>
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    @if (!conMascotaEnRuta()) {
      <section class="panel bloque">
        <h2>{{ 'Introducir código' | traducir }}</h2>
        <p>
          {{
            'Introduce el código que te ha dado el propietario para añadir la mascota a tu cuenta.'
              | traducir
          }}
        </p>
        <app-formulario
          [campos]="campoCodigo"
          [valores]="valoresCodigo"
          [ocupado]="ocupado()"
          etiquetaGuardar="Consultar invitación"
          (guardar)="consultar($event)"
          (cancelar)="cancelarInvitacion()"
        />
        @if (invitacion(); as i) {
          <div class="confirmacion">
            <h3>{{ i.nombre }}</h3>
            <p>
              {{ 'Permiso' | traducir }}: {{ i.permiso | traducir }} · {{ 'Caduca' | traducir }}:
              {{ i.caduca_en | fechaLocalizada: 'medium' }}
            </p>
            <p>{{ resumen(i.permisos) }}</p>
            <button class="boton primario" [disabled]="ocupado()" (click)="aceptar()">
              {{ 'Aceptar invitación' | traducir }}</button
            ><button class="boton" [disabled]="ocupado()" (click)="cancelarInvitacion()">
              {{ 'Cancelar' | traducir }}
            </button>
          </div>
        }
      </section>
    }
    @if (app.mascota(); as m) {
      @if (m.permiso === 'propietario') {
        <section class="panel bloque">
          <h2>{{ 'Compartir mascota' | traducir }} · {{ m.nombre }}</h2>
          <p>{{ 'El código es de un solo uso y caduca a los 20 minutos.' | traducir }}</p>
          <p class="ayuda ayuda-permisos">
            {{ 'Si no marcas ninguna casilla, el acceso será de solo lectura.' | traducir }}
          </p>
          <app-formulario
            [campos]="camposCompartir"
            [valores]="valoresCompartir"
            [ocupado]="ocupado()"
            etiquetaGuardar="Generar código"
            (guardar)="generar($event)"
            (cancelar)="limpiarCompartir()"
          />
          @if (codigoGenerado()) {
            <div class="codigo-panel" role="status">
              <code class="codigo-grande">{{ codigoGenerado() }}</code
              ><button class="boton" (click)="copiar()">{{ 'Copiar código' | traducir }}</button>
            </div>
          }
          @for (c of codigos(); track c.id) {
            <article class="actividad">
              <div class="actividad-texto">
                <strong>#{{ c.id }} · {{ c.permiso | traducir }}</strong
                ><small
                  >{{ 'Caduca' | traducir }}: {{ c.caduca_en | fechaLocalizada: 'medium' }} ·
                  {{ estadoCodigo(c) | traducir }}</small
                >
                @if (c.permiso === 'ayudante') {
                  <small>{{ resumen(c.permisos) }}</small>
                }
              </div>
              @if (estadoCodigo(c) === 'Disponible') {
                <button class="boton pequeno" [disabled]="ocupado()" (click)="cancelarCodigo(c.id)">
                  {{ 'Cancelar código' | traducir }}
                </button>
              }
            </article>
          }
        </section>
      }
      <section class="panel bloque">
        <h2>{{ 'Personas con acceso' | traducir }}</h2>
        @for (c of personas(); track c.usuario_id) {
          <article class="actividad">
            <div class="actividad-texto">
              <strong>{{ c.nombre }}</strong
              ><small>{{ c.permiso | traducir }}</small>
              @if (c.permiso === 'ayudante') {
                <small>{{ resumen(c.permisos) }}</small>
              }
            </div>
            @if (m.permiso === 'propietario' && c.usuario_id !== app.usuario()?.id) {
              <div class="pestanas">
                <button class="boton pequeno" [disabled]="ocupado()" (click)="editarPermisos(c)">
                  {{ 'Editar permisos' | traducir }}</button
                ><button
                  class="boton pequeno peligro"
                  [disabled]="ocupado()"
                  (click)="editando.set(null); revocando.set(c)"
                >
                  {{ 'Revocar' | traducir }}
                </button>
              </div>
            }
          </article>
        }
        @if (m.permiso === 'ayudante') {
          <button
            class="boton peligro bloque"
            (click)="
              revocando.set({
                usuario_id: app.usuario()!.id,
                nombre: app.usuario()!.nombre,
                permiso: 'ayudante',
              })
            "
          >
            {{ 'Abandonar colaboración' | traducir }}
          </button>
        }
      </section>
      @if (editando(); as c) {
        <section class="panel bloque">
          <h2>{{ 'Editar permisos' | traducir }} · {{ c.nombre }}</h2>
          <app-formulario
            [campos]="camposEdicion"
            [valores]="valoresPermisos"
            [ocupado]="ocupado()"
            (guardar)="guardarPermisos($event)"
            (cancelar)="editando.set(null)"
          />
        </section>
      }
      @if (revocando(); as c) {
        <section class="panel confirmacion">
          <h2>{{ '¿Retirar el acceso?' | traducir }} {{ c.nombre }}</h2>
          <p>
            {{
              'El acceso se revoca inmediatamente. Se conservan los registros y su autoría.'
                | traducir
            }}
          </p>
          @if (c.permiso === 'propietario') {
            <app-formulario
              [campos]="camposConfirmacion"
              [ocupado]="ocupado()"
              etiquetaGuardar="Confirmar"
              (guardar)="revocar(c.usuario_id, $event)"
              (cancelar)="revocando.set(null)"
            />
          } @else {
            <button class="boton" (click)="revocando.set(null)">{{ 'Cancelar' | traducir }}</button
            ><button class="boton peligro" [disabled]="ocupado()" (click)="revocar(c.usuario_id)">
              {{ 'Confirmar' | traducir }}
            </button>
          }
        </section>
      }
    }
  `,
})
export class ColaboradoresComponent extends PaginaApi implements OnInit {
  private readonly idioma = inject(ServicioIdioma);
  private readonly ruta = inject(ActivatedRoute);
  readonly personas = signal<Colaborador[]>([]);
  readonly codigos = signal<Codigo[]>([]);
  readonly codigoGenerado = signal('');
  readonly revocando = signal<Colaborador | null>(null);
  readonly conMascotaEnRuta = signal(false);
  readonly invitacion = signal<{
    nombre: string;
    permiso: Permiso;
    permisos?: PermisoMascota[];
    caduca_en: string;
  } | null>(null);
  readonly editando = signal<Colaborador | null>(null);
  valoresPermisos: DatosFormulario = {};
  private codigoAceptado = '';
  valoresCodigo: DatosFormulario = {};
  valoresCompartir: DatosFormulario = { permiso: 'ayudante' };
  readonly campoCodigo: Campo[] = [
    { clave: 'codigo', etiqueta: 'Código para compartir', requerido: true, max: 30 },
  ];
  readonly camposPermisos: Campo[] = permisosMascota.map((p) => ({
    clave: p.clave,
    etiqueta: p.etiqueta,
    tipo: 'checkbox',
  }));
  readonly camposConfirmacion: Campo[] = [
    {
      clave: 'contrasena_actual',
      etiqueta: 'Contraseña actual',
      tipo: 'password',
      requerido: true,
    },
  ];
  readonly camposCompartir: Campo[] = [...this.camposPermisos, ...this.camposConfirmacion];
  get camposEdicion(): Campo[] {
    return this.camposPermisos;
  }
  ngOnInit() {
    this.conMascotaEnRuta.set(this.ruta.snapshot.queryParamMap.has('mascota'));
    const id = Number(this.ruta.snapshot.queryParamMap.get('mascota'));
    if (this.app.mascotas().some((m) => m.id === id)) this.app.mascotaSeleccionada.set(id);
    void this.ejecutar(() => this.cargar());
  }
  async cargar() {
    const m = this.app.mascota();
    this.personas.set([]);
    this.codigos.set([]);
    if (!m || !this.app.conectado()) return;
    const [p, c] = await Promise.all([
      this.api.get<{ propietario: Colaborador; colaboradores: Colaborador[] }>(
        `mascotas/${m.id}/colaboradores`,
      ),
      m.permiso === 'propietario'
        ? this.api.get<Codigo[]>(`mascotas/${m.id}/codigos`)
        : Promise.resolve([]),
    ]);
    this.personas.set([p.propietario, ...p.colaboradores]);
    this.codigos.set(c);
  }
  limpiarCompartir() {
    this.valoresCompartir = { permiso: 'ayudante' };
    this.codigoGenerado.set('');
  }
  cambiarMascota() {
    this.limpiarCompartir();
    this.revocando.set(null);
    this.editando.set(null);
    void this.ejecutar(() => this.cargar());
  }
  cancelarInvitacion() {
    this.invitacion.set(null);
    this.codigoAceptado = '';
    this.valoresCodigo = {};
  }
  consultar(d: DatosFormulario) {
    this.invitacion.set(null);
    this.codigoAceptado = '';
    void this.ejecutar(async () => {
      const i = await this.api.enviar<{
        nombre: string;
        permiso: Permiso;
        permisos?: PermisoMascota[];
        caduca_en: string;
      }>('POST', 'compartir/consultar', d);
      this.codigoAceptado = String(d['codigo']);
      this.invitacion.set(i);
    });
  }
  aceptar() {
    void this.ejecutar(async () => {
      const r = await this.api.enviar<{ mascota_id: number }>('POST', 'compartir/aceptar', {
        codigo: this.codigoAceptado,
      });
      await this.app.recargarMascotas();
      this.app.mascotaSeleccionada.set(r.mascota_id);
      this.cancelarInvitacion();
      this.limpiarCompartir();
      await this.cargar();
    }, 'Mascota compartida añadida.');
  }
  generar(d: DatosFormulario) {
    this.codigoGenerado.set('');
    const permiso = 'ayudante';
    const permisos = this.seleccionados(d);
    void this.ejecutar(async () => {
      try {
        const r = await this.api.enviar<{ codigo: string }>(
          'POST',
          `mascotas/${this.app.mascotaSeleccionada()}/codigos`,
          { permiso, permisos, contrasena_actual: d['contrasena_actual'] },
        );
        this.codigoGenerado.set(r.codigo);
        await this.cargar();
      } finally {
        this.valoresCompartir = { permiso, ...Object.fromEntries(permisos.map((p) => [p, true])) };
      }
    });
  }
  editarPermisos(c: Colaborador) {
    this.revocando.set(null);
    this.valoresPermisos = {
      permiso: c.permiso,
      ...Object.fromEntries((c.permisos ?? []).map((p) => [p, true])),
    };
    this.editando.set(c);
  }
  guardarPermisos(d: DatosFormulario) {
    const c = this.editando();
    if (!c) return;
    void this.ejecutar(async () => {
      await this.api.enviar(
        'PATCH',
        `mascotas/${this.app.mascotaSeleccionada()}/colaboradores/${c.usuario_id}`,
        { permiso: 'ayudante', permisos: this.seleccionados(d) },
      );
      this.editando.set(null);
      await this.app.recargarMascotas();
      await this.cargar();
    }, 'Permisos actualizados.');
  }
  private seleccionados(d: DatosFormulario) {
    return permisosMascota
      .filter((p) => this.camposPermisos.some((c) => c.clave === p.clave) && d[p.clave] === true)
      .map((p) => p.clave);
  }
  resumen(permisos: PermisoMascota[] = []) {
    return (
      permisosMascota
        .filter((p) => permisos.includes(p.clave))
        .map((p) => this.idioma.traducir(p.etiqueta))
        .join(' · ') || this.idioma.traducir('Solo lectura')
    );
  }
  cancelarCodigo(id: number) {
    void this.ejecutar(async () => {
      await this.api.enviar('DELETE', `mascotas/${this.app.mascotaSeleccionada()}/codigos/${id}`);
      this.codigoGenerado.set('');
      await this.cargar();
    }, 'Código cancelado.');
  }
  copiar() {
    void this.ejecutar(async () => {
      await navigator.clipboard.writeText(this.codigoGenerado());
    }, 'Código copiado.');
  }
  estadoCodigo(c: Codigo) {
    return c.usado_en
      ? 'Utilizado'
      : c.cancelado_en
        ? 'Cancelado'
        : new Date(c.caduca_en).getTime() <= Date.now()
          ? 'Caducado'
          : 'Disponible';
  }
  revocar(id: number, datos: DatosFormulario = {}) {
    void this.ejecutar(async () => {
      await this.api.enviar(
        'DELETE',
        `mascotas/${this.app.mascotaSeleccionada()}/colaboradores/${id}`,
        datos,
      );
      this.revocando.set(null);
      await this.app.recargarMascotas();
      await this.cargar();
    }, 'Acceso retirado.');
  }
}
