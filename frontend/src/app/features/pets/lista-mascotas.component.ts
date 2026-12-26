import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ServicioIdioma } from '../../core/services/servicio-idioma';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DatosFormulario, Permiso } from '../../shared/models/api';
import { PermisoMascota, permisosMascota } from '../../shared/models/permisos';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
@Component({
  imports: [
    FormsModule,
    RouterLink,
    TraducirPipe,
    FechaLocalizadaPipe,
    EstadoPaginaComponent,
    FormularioCamposComponent,
  ],
  styles: `
    .selector-nuevo-mascotas {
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
    .menu-nuevo-mascotas {
      position: absolute;
      bottom: calc(100% + 10px);
      right: 0;
      min-width: 240px;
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
    .menu-nuevo-mascotas[hidden] {
      display: none;
    }
    .menu-nuevo-mascotas a,
    .menu-nuevo-mascotas button {
      width: 100%;
      justify-content: flex-start;
      border: 0;
    }
    @media (min-width: 768px) {
      .selector-nuevo-mascotas {
        right: 24px;
        bottom: 24px;
      }
    }
  `,
  template: `
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Mis mascotas' | traducir }}</h1>
      </div>
    </div>
    <app-estado [error]="error()" [ocupado]="ocupado()" />
    @if (mostrarCodigo()) {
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
          (cancelar)="cerrarCodigo()"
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
    } @else {
      <div class="filtros">
        <label
          >{{ 'Buscar mascota' | traducir
          }}<input
            type="search"
            [placeholder]="'Nombre o especie…' | traducir"
            [ngModel]="busqueda()"
            (ngModelChange)="busqueda.set($event)" /></label
        ><span>{{ filtradas().length }} {{ 'mascotas' | traducir }}</span>
      </div>
      <div class="tarjetas-mascotas">
        @for (m of filtradas(); track m.id) {
          <article class="tarjeta-mascota">
            <a [routerLink]="['/mascotas', m.id]"
              ><div class="retrato">
                @if (m.foto_url) {
                  <img [src]="m.foto_url" [alt]="m.nombre" />
                } @else {
                  <span aria-hidden="true">🐾</span>
                }
                <span class="insignia clara">{{ m.permiso | traducir }}</span>
              </div>
              <div class="cuerpo-tarjeta">
                <span class="sobrelinea">{{ m.otra_especie || m.especie.nombre | traducir }}</span>
                <h2>{{ m.nombre }} <span>↗</span></h2>
                <p>{{ m.raza || ('Sin especificar' | traducir) }}</p>
                @if (m.alerta_stock) {
                  <p class="aviso-error" style="margin: 8px 0 0; font-size: 12px">
                    {{ 'Aviso de reposición' | traducir }}
                  </p>
                }
              </div></a
            >
          </article>
        } @empty {
          <section class="panel vacio estado-vacio" role="status">
            <span class="vacio-icono" aria-hidden="true">{{
              app.mascotas().length ? '⌕' : '🐾'
            }}</span>
            @if (app.mascotas().length) {
              <h2>{{ 'No hay coincidencias' | traducir }}</h2>
              <p>
                {{
                  'Prueba con otro nombre o especie, o borra la búsqueda para ver todas tus mascotas.'
                    | traducir
                }}
              </p>
              <button class="boton" (click)="busqueda.set('')">
                {{ 'Limpiar búsqueda' | traducir }}
              </button>
            } @else {
              <h2>{{ 'Todavía no hay mascotas' | traducir }}</h2>
              <p>
                {{ 'Añade una mascota o introduce un código para empezar.' | traducir }}
              </p>
              <div class="pestanas">
                <a class="boton primario" routerLink="/mascotas/nueva">{{
                  'Añadir mascota como propietario' | traducir
                }}</a>
                <button type="button" class="boton" (click)="abrirCodigo()">
                  {{ 'Añadir mascota como ayudante' | traducir }}
                </button>
              </div>
            }
          </section>
        }
      </div>
    }
    @if (!mostrarCodigo()) {
      <div class="selector-nuevo-mascotas">
        <div class="menu-nuevo-mascotas" role="menu" [hidden]="!menuAcciones()">
          <a
            class="boton"
            role="menuitem"
            routerLink="/mascotas/nueva"
            (click)="menuAcciones.set(false)"
            >{{ 'Añadir mascota como propietario' | traducir }}</a
          >
          <button
            type="button"
            role="menuitem"
            class="boton"
            (click)="menuAcciones.set(false); abrirCodigo()"
          >
            {{ 'Añadir mascota como ayudante' | traducir }}
          </button>
          <a
            class="boton"
            role="menuitem"
            routerLink="/mascotas/papelera"
            (click)="menuAcciones.set(false)"
            >{{ 'Recuperar mascota borrada' | traducir }}</a
          >
        </div>
        <button
          type="button"
          class="boton primario fab-anadir"
          [attr.aria-label]="'Nuevo registro' | traducir"
          [attr.aria-expanded]="menuAcciones()"
          (click)="menuAcciones.set(!menuAcciones())"
        >
          <span aria-hidden="true">{{ menuAcciones() ? '×' : '+' }}</span>
        </button>
      </div>
    }
  `,
})
export class ListaMascotasComponent extends PaginaApi {
  readonly idiomas = inject(ServicioIdioma);
  readonly busqueda = signal('');
  readonly menuAcciones = signal(false);
  readonly mostrarCodigo = signal(false);
  readonly invitacion = signal<{
    nombre: string;
    permiso: Permiso;
    permisos?: PermisoMascota[];
    caduca_en: string;
  } | null>(null);
  private codigoAceptado = '';
  valoresCodigo: DatosFormulario = {};
  readonly campoCodigo: Campo[] = [
    { clave: 'codigo', etiqueta: 'Código para compartir', requerido: true, max: 30 },
  ];
  readonly filtradas = computed(() =>
    this.app
      .mascotas()
      .filter((m) =>
        `${m.nombre} ${m.especie.nombre} ${this.idiomas.traducir(m.especie.nombre)} ${m.otra_especie ?? ''}`
          .toLocaleLowerCase()
          .includes(this.busqueda().trim().toLocaleLowerCase()),
      ),
  );
  abrirCodigo() {
    this.error.set('');
    this.mostrarCodigo.set(true);
  }
  cerrarCodigo() {
    this.cancelarInvitacion();
    this.mostrarCodigo.set(false);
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
      this.cerrarCodigo();
      await this.router.navigate(['/mascotas', r.mascota_id]);
    });
  }
  resumen(permisos?: PermisoMascota[]) {
    return permisos?.length
      ? permisos
          .map((c) =>
            this.idiomas.traducir(permisosMascota.find((p) => p.clave === c)?.etiqueta ?? c),
          )
          .join(' · ')
      : this.idiomas.traducir('Solo lectura');
  }
}
