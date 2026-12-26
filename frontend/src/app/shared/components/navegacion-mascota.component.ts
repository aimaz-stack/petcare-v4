import { Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ServicioAplicacion } from '../../core/services/servicio-aplicacion';
import { ServicioIdioma } from '../../core/services/servicio-idioma';
import { TraducirPipe } from '../pipes/traducir.pipe';

export type SeccionMascota =
  'ficha' | 'historial' | 'tratamientos' | 'calendario' | 'colaboradores' | 'emergencia';

@Component({
  selector: 'app-navegacion-mascota',
  imports: [RouterLink, TraducirPipe],
  host: {
    '(document:click)': 'alHacerClicFuera($event)',
    '(document:keydown.escape)': 'abierto.set(false)',
  },
  styles: `
    :host {
      display: block;
    }
    .titulo-pagina-mascota {
      flex-direction: column;
      align-items: stretch;
      gap: 12px;
    }
    .cabecera-mascota {
      width: 100%;
      min-width: 0;
    }
    .cabecera-fila {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .cabecera-izquierda {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .volver-compacto {
      display: none;
      align-items: center;
      justify-content: center;
      min-width: 36px;
      min-height: 36px;
      border-radius: 8px;
      color: var(--muted, #586b60);
      font-size: 18px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .volver-compacto:hover {
      background: var(--fondo-suave, #e9f3ee);
      color: var(--verde, #1e5641);
    }
    .emergencia-mascota-compacta {
      min-width: 40px;
      min-height: 40px;
      padding: 8px 12px;
      flex-shrink: 0;
    }
    .desplegable-mascota {
      position: relative;
      display: inline-block;
      max-width: 100%;
      margin: 2px 0;
    }
    .selector-titulo-mascota {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      width: auto;
      max-width: 100%;
      font: inherit;
      font-size: clamp(24px, 3.2vw, 36px);
      font-weight: 700;
      line-height: 1.15;
      color: inherit;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 2px 8px 2px 6px;
      cursor: pointer;
      text-align: left;
    }
    .selector-titulo-mascota:hover,
    .selector-titulo-mascota:focus-visible,
    .selector-titulo-mascota[aria-expanded='true'] {
      border-color: var(--borde, #cbd6c7);
      background: var(--fondo-suave, #f4f7f1);
    }
    .nombre-mascota {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .flecha-desplegable {
      flex-shrink: 0;
      transition: transform 0.15s ease;
    }
    .flecha-desplegable.abierta {
      transform: rotate(180deg);
    }
    .menu-mascotas {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      min-width: max(100%, 190px);
      max-width: min(320px, 85vw);
      max-height: 280px;
      overflow-y: auto;
      z-index: 40;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px;
      background: var(--fondo-panel, #fff);
      border: 1px solid var(--borde, #dce4dc);
      border-radius: 10px;
      box-shadow: 0 10px 26px rgba(25, 42, 35, 0.14);
    }
    .opcion-mascota {
      display: block;
      width: 100%;
      text-align: left;
      padding: 9px 12px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .opcion-mascota:hover,
    .opcion-mascota:focus-visible {
      background: var(--fondo-suave, #f4f7f1);
    }
    .opcion-mascota.activa {
      background: var(--fondo-suave, #eaf2ec);
      color: var(--verde, #285b4d);
      font-weight: 600;
    }
    .pestanas-mascota {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 8px;
      overflow-x: auto;
      white-space: nowrap;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
      padding-bottom: 2px;
    }
    .pestanas-mascota::-webkit-scrollbar {
      display: none;
    }
    .pestanas-mascota .boton {
      flex: 0 0 auto;
      padding: 8px 13px;
      min-height: 38px;
      font-size: 13px;
    }
    .pestanas-mascota .boton.tab-marca {
      background: var(--color-marca-suave);
      color: var(--color-marca);
      border-color: var(--color-marca);
      font-weight: 700;
    }
    .pestanas-mascota .boton.tab-historial {
      background: var(--color-historial-suave);
      color: var(--color-historial);
      border-color: var(--color-historial);
      font-weight: 700;
    }
    .pestanas-mascota .boton.tab-tratamientos {
      background: var(--color-tratamientos-suave);
      color: var(--color-tratamientos);
      border-color: var(--color-tratamientos);
      font-weight: 700;
    }
    @media (max-width: 767px) {
      .volver-escritorio,
      .sobrelinea-mascota,
      .meta-mascota-sub,
      .etiqueta-emergencia-mascota,
      .pestanas-mascota {
        display: none;
      }
      .volver-compacto {
        display: inline-flex;
      }
      .titulo-pagina-mascota {
        gap: 8px;
        margin-bottom: 12px;
        padding-block: 4px;
      }
    }
  `,
  template: `
    @if (mostrarVolver()) {
      <a class="volver volver-escritorio" routerLink="/mascotas">{{
        '← Mis mascotas' | traducir
      }}</a>
    }
    <div class="titulo-pagina titulo-pagina-mascota">
      <div class="cabecera-mascota">
        <p class="sobrelinea sobrelinea-mascota">{{ 'FICHA DE MASCOTA' | traducir }}</p>
        <div class="cabecera-fila">
          <div class="cabecera-izquierda">
            @if (mostrarVolver()) {
              <a
                class="volver-compacto"
                routerLink="/mascotas"
                [attr.aria-label]="'Volver a mis mascotas' | traducir"
                >←</a
              >
            }
            @if (mostrarSelector() && (app.mascotas().length || permitirTodas())) {
              <div class="desplegable-mascota">
                <button
                  type="button"
                  class="selector-titulo-mascota"
                  [attr.aria-label]="'Mascota' | traducir"
                  [attr.aria-expanded]="abierto()"
                  aria-haspopup="listbox"
                  [disabled]="ocupado()"
                  (click)="alternar($event)"
                >
                  <span class="nombre-mascota">{{ etiquetaActual() }}</span>
                  <svg
                    class="flecha-desplegable"
                    [class.abierta]="abierto()"
                    aria-hidden="true"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
                @if (abierto()) {
                  <div
                    class="menu-mascotas"
                    role="listbox"
                    [attr.aria-label]="'Mascota' | traducir"
                  >
                    @if (permitirTodas()) {
                      <button
                        type="button"
                        role="option"
                        class="opcion-mascota"
                        [class.activa]="mascotaId() === 0"
                        [attr.aria-selected]="mascotaId() === 0"
                        (click)="seleccionar(0)"
                      >
                        {{ 'Todas las mascotas' | traducir }}
                      </button>
                    }
                    @for (m of app.mascotas(); track m.id) {
                      <button
                        type="button"
                        role="option"
                        class="opcion-mascota"
                        [class.activa]="mascotaId() === m.id"
                        [attr.aria-selected]="mascotaId() === m.id"
                        (click)="seleccionar(m.id)"
                      >
                        {{ m.nombre }}
                      </button>
                    }
                  </div>
                }
              </div>
            } @else if (mascotaActual(); as m) {
              <h1>{{ m.nombre }}</h1>
            }
          </div>
          @if (mascotaId() > 0 && activa() !== 'emergencia') {
            <a
              class="boton acceso-emergencia emergencia-mascota-compacta"
              [routerLink]="['/mascotas', mascotaId(), 'emergencia']"
              [attr.aria-label]="'Emergencia veterinaria' | traducir"
            >
              <span aria-hidden="true">✚</span>
              <span class="etiqueta-emergencia-mascota">{{
                'Emergencia veterinaria' | traducir
              }}</span>
            </a>
          }
        </div>
        @if (mascotaActual(); as m) {
          <p class="meta-mascota-sub">
            {{ m.otra_especie || m.especie.nombre | traducir }} · {{ m.permiso | traducir }}
          </p>
        }
      </div>
      @if (mascotaId() > 0) {
        <nav class="pestanas-mascota" [attr.aria-label]="'FICHA DE MASCOTA' | traducir">
          <a
            class="boton"
            [class.tab-marca]="activa() === 'ficha'"
            [attr.aria-current]="activa() === 'ficha' ? 'page' : null"
            [routerLink]="['/mascotas', mascotaId()]"
            >{{ 'Ficha' | traducir }}</a
          >
          <a
            class="boton"
            [class.tab-historial]="activa() === 'historial'"
            [attr.aria-current]="activa() === 'historial' ? 'page' : null"
            routerLink="/historial"
            [queryParams]="{ mascota: mascotaId() }"
            >{{ 'Historial' | traducir }}</a
          >
          <a
            class="boton"
            [class.tab-tratamientos]="activa() === 'tratamientos'"
            [attr.aria-current]="activa() === 'tratamientos' ? 'page' : null"
            routerLink="/tratamientos"
            [queryParams]="{ mascota: mascotaId() }"
            >{{ 'Tratamientos' | traducir }}</a
          >
          <a
            class="boton"
            [class.tab-marca]="activa() === 'colaboradores'"
            [attr.aria-current]="activa() === 'colaboradores' ? 'page' : null"
            routerLink="/colaboradores"
            [queryParams]="{ mascota: mascotaId() }"
            >{{ 'Compartir' | traducir }}</a
          >
          <ng-content />
        </nav>
      }
    </div>
    @if (mostrarAyudaSinMascotas() && !app.mascotas().length) {
      <p class="ayuda">
        {{ 'Añade una mascota o introduce un código en Colaboradores para empezar.' | traducir }}
      </p>
    }
  `,
})
export class NavegacionMascotaComponent {
  readonly app = inject(ServicioAplicacion);
  private readonly idiomas = inject(ServicioIdioma);
  private readonly elemento = inject(ElementRef<HTMLElement>);

  readonly mascotaId = input.required<number>();
  readonly activa = input.required<SeccionMascota>();
  readonly ocupado = input(false);
  readonly mostrarSelector = input(true);
  readonly permitirTodas = input(false);
  readonly mostrarVolver = input(true);
  readonly mostrarAyudaSinMascotas = input(false);
  readonly cambio = output<number>();

  readonly abierto = signal(false);

  readonly mascotaActual = computed(
    () => this.app.mascotas().find((m) => m.id === this.mascotaId()) ?? null,
  );

  readonly etiquetaActual = computed(() => {
    const actual = this.mascotaActual();
    if (actual) return actual.nombre;
    if (this.permitirTodas()) return this.idiomas.traducir('Todas las mascotas');
    return this.idiomas.traducir('Selecciona una mascota');
  });

  alternar(evento: MouseEvent) {
    evento.stopPropagation();
    this.abierto.update((v) => !v);
  }

  alHacerClicFuera(evento: MouseEvent) {
    if (this.abierto() && !this.elemento.nativeElement.contains(evento.target as Node)) {
      this.abierto.set(false);
    }
  }

  seleccionar(id: number) {
    this.abierto.set(false);
    if (id === this.mascotaId()) return;
    if (!this.permitirTodas() && id > 0) {
      this.app.mascotaSeleccionada.set(id);
    }
    this.cambio.emit(id);
  }
}
