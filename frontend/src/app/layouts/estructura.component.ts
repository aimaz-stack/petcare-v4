import { Location } from '@angular/common';
import { TraducirPipe } from '../shared/pipes/traducir.pipe';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ServicioIdioma } from '../core/services/servicio-idioma';
import { ServicioTema } from '../core/services/servicio-tema';
import { PaginaApi } from '../shared/components/pagina-api';
import { EstadoPaginaComponent } from '../shared/components/estado-pagina.component';
import { tiposHistorial } from '../features/veterinary-history/campos-historial';
import {
  IsActiveMatchOptions,
  NavigationEnd,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';

@Component({
  selector: 'app-estructura',
  imports: [TraducirPipe, RouterLink, RouterLinkActive, RouterOutlet, EstadoPaginaComponent],
  host: {
    '(window:resize)': 'actualizarIndicadoresScroll()',
  },
  template: `
    <a class="salto" href="#contenido">{{ 'Saltar al contenido' | traducir }}</a>
    <aside class="barra" [class.menu-abierto]="menuAbierto()" (keydown.escape)="cerrarMenu(true)">
      <a class="marca" [routerLink]="app.espacio() === 'refugio' ? '/refugio' : '/inicio'"
        ><span class="simbolo">✣</span> PetCare<span class="punto">.</span></a
      >
      <button
        #botonMenu
        type="button"
        class="boton menu-movil"
        aria-controls="navegacion-principal"
        [attr.aria-expanded]="menuAbierto()"
        (click)="menuAbierto.set(!menuAbierto())"
      >
        {{ (menuAbierto() ? 'Cerrar menú' : 'Menú') | traducir }}
        <span aria-hidden="true">{{ menuAbierto() ? '×' : '☰' }}</span>
      </button>
      <p class="etiqueta-nav">{{ 'ESPACIO DE CUIDADOS' | traducir }}</p>
      <nav id="navegacion-principal" [attr.aria-label]="'Navegación principal' | traducir">
        @if (app.usuario()) {
          @for (enlace of enlacesVisibles; track enlace.ruta) {
            <a
              [routerLink]="enlace.ruta"
              [class.nav-agenda]="enlace.ruta === '/calendario'"
              [class.nav-marca]="enlace.ruta !== '/calendario'"
              (click)="cerrarMenu()"
              routerLinkActive="seleccionado"
              [routerLinkActiveOptions]="opcionesEnlaceActivo"
              ariaCurrentWhenActive="page"
            >
              <span aria-hidden="true" class="icono-nav">
                @switch (enlace.icono) {
                  @case ('huella') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      focusable="false"
                    >
                      <ellipse cx="5" cy="10" rx="1.6" ry="2.1" transform="rotate(-24 5 10)" />
                      <ellipse
                        cx="9.3"
                        cy="6.8"
                        rx="1.6"
                        ry="2.2"
                        transform="rotate(-10 9.3 6.8)"
                      />
                      <ellipse
                        cx="14.7"
                        cy="6.8"
                        rx="1.6"
                        ry="2.2"
                        transform="rotate(10 14.7 6.8)"
                      />
                      <ellipse cx="19" cy="10" rx="1.6" ry="2.1" transform="rotate(24 19 10)" />
                      <path
                        d="M7.4 15.4c1.4-1.6 2.5-3.5 4.6-3.5s3.2 1.9 4.6 3.5c1.7 2 1.6 4.6-.9 4.6-1.5 0-2.6-.8-3.7-.8s-2.2.8-3.7.8c-2.5 0-2.6-2.6-.9-4.6Z"
                      />
                    </svg>
                  }
                  @case ('personas') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      focusable="false"
                    >
                      <circle cx="9" cy="7.5" r="3" />
                      <path
                        d="M3 19v-1.2a4.5 4.5 0 0 1 4.5-4.5h3a4.5 4.5 0 0 1 4.5 4.5V19M16 5a2.8 2.8 0 0 1 0 5.5m2 3a4.3 4.3 0 0 1 3 4.1V19"
                      />
                    </svg>
                  }
                  @case ('refugio') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      focusable="false"
                    >
                      <path
                        d="M3 19.5V9l9-5 9 5v10.5H3Zm9-3.3-2.5-2.4a1.8 1.8 0 0 1 2.5-2.5 1.8 1.8 0 0 1 2.5 2.5L12 16.2Z"
                      />
                    </svg>
                  }
                  @default {
                    {{ enlace.icono }}
                  }
                }</span
              >{{ enlace.nombre | traducir }}
            </a>
          }
        } @else {
          <a routerLink="/acceso" routerLinkActive="seleccionado" ariaCurrentWhenActive="page"
            ><span aria-hidden="true" class="icono-nav">♧</span>{{ 'Iniciar sesión' | traducir }}</a
          >
        }
      </nav>
      <div class="perfil">
        <span class="avatar" aria-hidden="true">{{ iniciales }}</span>
        <div>
          @if (app.usuario()) {
            <a class="nombre-perfil" routerLink="/cuenta">{{ app.usuario()?.nombre }}</a>
          } @else {
            <strong>{{ 'Mi espacio' | traducir }}</strong>
          }
          @if (app.usuario()) {
            <button class="enlace-boton" [disabled]="ocupado()" (click)="salir()">
              {{ 'Cerrar sesión' | traducir }}
            </button>
          } @else {
            <a routerLink="/acceso">{{ 'Iniciar sesión' | traducir }}</a>
          }
        </div>
      </div>
    </aside>
    <div class="zona-principal">
      <header class="cabecera">
        <a
          class="marca marca-movil"
          [routerLink]="app.espacio() === 'refugio' ? '/refugio' : '/inicio'"
          ><span class="simbolo">✣</span> PetCare<span class="punto">.</span></a
        >
        @if (!app.usuario()) {
          <span class="lema-cabecera">{{ 'Un hogar para sus cuidados' | traducir }}</span>
        }
        <div class="controles-cabecera">
          @if (app.usuario() && app.espacio() === 'personal') {
            <a
              class="boton acceso-emergencia cabecera-emergencia"
              routerLink="/emergencia"
              routerLinkActive="seleccionado"
              ariaCurrentWhenActive="page"
              [attr.aria-label]="'Emergencia veterinaria' | traducir"
            >
              <span aria-hidden="true">✚</span>
              <span class="etiqueta-emergencia">{{ 'Emergencia veterinaria' | traducir }}</span>
            </a>
          }
          <button
            type="button"
            class="boton"
            id="tema"
            [attr.aria-label]="'Modo oscuro' | traducir"
            [attr.aria-pressed]="tema.oscuro()"
            (click)="tema.alternar()"
          >
            <span aria-hidden="true">{{ tema.oscuro() ? '☀' : '☾' }}</span>
          </button>
          <button
            type="button"
            class="boton"
            id="idioma"
            [attr.aria-label]="
              (idiomas.idioma() === 'es' ? 'Cambiar a euskera' : 'Cambiar a castellano') | traducir
            "
            (click)="idiomas.cambiar(idiomas.idioma() === 'es' ? 'eu' : 'es')"
          >
            {{ idiomas.idioma().toUpperCase() }}
          </button>
        </div>
      </header>
      @if (app.estado() === 'pendiente' || app.estado() === 'sin_conexion') {
        <div class="aviso-conexion" role="status">
          {{
            (app.estado() === 'pendiente'
              ? 'PostgreSQL no está disponible o faltan las migraciones. Comprueba el servidor y vuelve a intentarlo.'
              : 'No se puede conectar con la API. Comprueba que Laravel está arrancado.'
            ) | traducir
          }}
          <button class="enlace-boton" (click)="reintentar()">
            {{ 'Reintentar conexión' | traducir }}
          </button>
        </div>
      }
      <app-estado [error]="error()" />
      <main id="contenido" tabindex="-1"><router-outlet /></main>
      <footer>{{ 'PetCare · Cuidar es mejor en compañía' | traducir }}</footer>
    </div>
    @if (app.usuario()) {
      <nav
        class="barra-inferior"
        [class.modo-historial]="enHistorial()"
        [class.modo-tratamiento]="enTratamiento()"
        [class.modo-emergencia]="enEmergencia()"
        [class.modo-mascota]="
          !enHistorial() && !enTratamiento() && !enEmergencia() && mascotaActivaId() > 0
        "
        [class.modo-global]="
          !enHistorial() && !enTratamiento() && !enEmergencia() && mascotaActivaId() === 0
        "
        [attr.aria-label]="'Navegación principal' | traducir"
      >
        @if (enEmergencia()) {
          @let em = app.emergenciaActiva()!;
          <div class="barra-scroll-envoltorio">
            @if (puedeScrollIzq()) {
              <span class="indicador-scroll indicador-izq" aria-hidden="true"
                ><span class="flecha-scroll">&lt;</span></span
              >
            }
            <div
              #carrilInferior
              class="barra-inferior-carril"
              (scroll)="actualizarIndicadoresScroll()"
            >
              <button type="button" class="nav-marca" (click)="enviarAccionEmergencia('ficha')">
                <span aria-hidden="true" class="icono-inferior">⌂</span>
                <span>{{ 'Volver a la ficha' | traducir }}</span>
              </button>
              @if (!em.refugio && !em.presentacion) {
                <button
                  type="button"
                  class="nav-marca"
                  (click)="enviarAccionEmergencia('presentacion')"
                >
                  <span aria-hidden="true" class="icono-inferior">✚</span>
                  <span>{{ 'Presentación clínica' | traducir }}</span>
                </button>
              }
              <button
                type="button"
                class="nav-emergencia seleccionado"
                (click)="enviarAccionEmergencia('imprimir')"
              >
                <span aria-hidden="true" class="icono-inferior">⎙</span>
                <span>{{ 'Imprimir / Guardar PDF' | traducir }}</span>
              </button>
            </div>
            @if (puedeScrollDer()) {
              <span class="indicador-scroll indicador-der" aria-hidden="true"
                ><span class="flecha-scroll">&gt;</span></span
              >
            }
          </div>
          <button type="button" class="nav-fijo-der" (click)="enviarAccionEmergencia('atras')">
            <span aria-hidden="true" class="icono-inferior">←</span>
            <span>{{ 'Atrás' | traducir }}</span>
          </button>
        } @else if (enTratamiento()) {
          @let trat = app.tratamientoActivo()!;
          <div class="barra-scroll-envoltorio">
            @if (puedeScrollIzq()) {
              <span class="indicador-scroll indicador-izq" aria-hidden="true"
                ><span class="flecha-scroll">&lt;</span></span
              >
            }
            <div
              #carrilInferior
              class="barra-inferior-carril"
              (scroll)="actualizarIndicadoresScroll()"
            >
              @if (trat.puedeEditar && trat.enCurso) {
                <button
                  type="button"
                  class="nav-tratamientos"
                  (click)="enviarAccionTratamiento('pauta')"
                >
                  <span aria-hidden="true" class="icono-inferior">✎</span>
                  <span>{{ 'Cambiar pauta' | traducir }}</span>
                </button>
                <button
                  type="button"
                  class="nav-emergencia"
                  (click)="enviarAccionTratamiento('cerrar')"
                >
                  <span aria-hidden="true" class="icono-inferior">✕</span>
                  <span>{{ 'Finalizar / cancelar' | traducir }}</span>
                </button>
              }
              @if (trat.tieneAtrasadas && trat.puedeRegistrar) {
                <button
                  type="button"
                  class="nav-tratamientos seleccionado"
                  (click)="enviarAccionTratamiento('administrar')"
                >
                  <span aria-hidden="true" class="icono-inferior">✓</span>
                  <span>{{ 'Administrar' | traducir }}</span>
                </button>
              }
              <button
                type="button"
                class="nav-tratamientos"
                (click)="enviarAccionTratamiento('dosis')"
              >
                <span aria-hidden="true" class="icono-inferior">☷</span>
                <span>{{ 'Ver dosis' | traducir }}</span>
              </button>
            </div>
            @if (puedeScrollDer()) {
              <span class="indicador-scroll indicador-der" aria-hidden="true"
                ><span class="flecha-scroll">&gt;</span></span
              >
            }
          </div>
          <button type="button" class="nav-fijo-der" (click)="enviarAccionTratamiento('atras')">
            <span aria-hidden="true" class="icono-inferior">←</span>
            <span>{{ 'Atrás' | traducir }}</span>
          </button>
        } @else if (enHistorial()) {
          <div class="barra-scroll-envoltorio">
            @if (puedeScrollIzq()) {
              <span class="indicador-scroll indicador-izq" aria-hidden="true"
                ><span class="flecha-scroll">&lt;</span></span
              >
            }
            <div
              #carrilInferior
              class="barra-inferior-carril"
              (scroll)="actualizarIndicadoresScroll()"
            >
              <button
                type="button"
                class="nav-historial"
                [class.seleccionado]="app.filtroHistorial() === ''"
                [attr.aria-pressed]="app.filtroHistorial() === ''"
                (click)="alPulsarFiltroHistorial('')"
              >
                <span aria-hidden="true" class="icono-inferior">▤</span>
                <span>{{ 'Todos' | traducir }}</span>
              </button>
              @for (t of tiposHistorial; track t.valor) {
                <button
                  type="button"
                  [class]="'nav-' + acentoHistorial(t.valor)"
                  [class.seleccionado]="app.filtroHistorial() === t.valor"
                  [attr.aria-pressed]="app.filtroHistorial() === t.valor"
                  (click)="alPulsarFiltroHistorial(t.valor)"
                >
                  <span aria-hidden="true" class="icono-inferior">{{
                    iconoHistorial(t.valor)
                  }}</span>
                  <span>{{ t.etiqueta | traducir }}</span>
                </button>
              }
            </div>
            @if (puedeScrollDer()) {
              <span class="indicador-scroll indicador-der" aria-hidden="true"
                ><span class="flecha-scroll">&gt;</span></span
              >
            }
          </div>
          <button type="button" class="nav-fijo-der" (click)="alPulsarAtrasHistorial()">
            <span aria-hidden="true" class="icono-inferior">←</span>
            <span>{{ 'Atrás' | traducir }}</span>
          </button>
        } @else if (mascotaActivaId() > 0) {
          @let primero = enlacesInferiores()[0];
          <div class="barra-scroll-envoltorio">
            @if (puedeScrollIzq()) {
              <span class="indicador-scroll indicador-izq" aria-hidden="true"
                ><span class="flecha-scroll">&lt;</span></span
              >
            }
            <div
              #carrilInferior
              class="barra-inferior-carril"
              (scroll)="actualizarIndicadoresScroll()"
            >
              @for (
                enlace of enlacesInferiores().slice(1);
                track enlace.ruta + ':' + enlace.nombre
              ) {
                <a
                  [routerLink]="enlace.ruta"
                  [queryParams]="enlace.queryParams ?? null"
                  [class]="'nav-' + enlace.acento"
                  routerLinkActive="seleccionado"
                  [routerLinkActiveOptions]="opcionesEnlaceActivo"
                  ariaCurrentWhenActive="page"
                >
                  <span aria-hidden="true" class="icono-inferior">
                    @switch (enlace.icono) {
                      @case ('huella') {
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.7"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          focusable="false"
                        >
                          <ellipse cx="5" cy="10" rx="1.6" ry="2.1" transform="rotate(-24 5 10)" />
                          <ellipse
                            cx="9.3"
                            cy="6.8"
                            rx="1.6"
                            ry="2.2"
                            transform="rotate(-10 9.3 6.8)"
                          />
                          <ellipse
                            cx="14.7"
                            cy="6.8"
                            rx="1.6"
                            ry="2.2"
                            transform="rotate(10 14.7 6.8)"
                          />
                          <ellipse cx="19" cy="10" rx="1.6" ry="2.1" transform="rotate(24 19 10)" />
                          <path
                            d="M7.4 15.4c1.4-1.6 2.5-3.5 4.6-3.5s3.2 1.9 4.6 3.5c1.7 2 1.6 4.6-.9 4.6-1.5 0-2.6-.8-3.7-.8s-2.2.8-3.7.8c-2.5 0-2.6-2.6-.9-4.6Z"
                          />
                        </svg>
                      }
                      @case ('historial') {
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.7"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          focusable="false"
                        >
                          <path
                            d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"
                          />
                          <rect x="9" y="3" width="6" height="4" rx="1" />
                          <path d="M9 12h6M9 16h4" />
                        </svg>
                      }
                      @case ('tratamientos') {
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.7"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          focusable="false"
                        >
                          <path
                            d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"
                          />
                          <path d="m8.5 8.5 7 7" />
                        </svg>
                      }
                      @default {
                        {{ enlace.icono }}
                      }
                    }
                  </span>
                  <span>{{ enlace.nombre | traducir }}</span>
                </a>
              }
            </div>
            @if (puedeScrollDer()) {
              <span class="indicador-scroll indicador-der" aria-hidden="true"
                ><span class="flecha-scroll">&gt;</span></span
              >
            }
          </div>
          <a
            [routerLink]="primero.ruta"
            [queryParams]="primero.queryParams ?? null"
            [class]="'nav-fijo-der nav-' + primero.acento"
            routerLinkActive="seleccionado"
            [routerLinkActiveOptions]="opcionesEnlaceActivo"
            ariaCurrentWhenActive="page"
          >
            <span aria-hidden="true" class="icono-inferior">{{ primero.icono }}</span>
            <span>{{ primero.nombre | traducir }}</span>
          </a>
        } @else {
          @for (enlace of enlacesInferiores(); track enlace.ruta + ':' + enlace.nombre) {
            <a
              [routerLink]="enlace.ruta"
              [queryParams]="enlace.queryParams ?? null"
              [class]="'nav-' + enlace.acento"
              routerLinkActive="seleccionado"
              [routerLinkActiveOptions]="opcionesEnlaceActivo"
              ariaCurrentWhenActive="page"
            >
              <span aria-hidden="true" class="icono-inferior">
                @switch (enlace.icono) {
                  @case ('huella') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      focusable="false"
                    >
                      <ellipse cx="5" cy="10" rx="1.6" ry="2.1" transform="rotate(-24 5 10)" />
                      <ellipse
                        cx="9.3"
                        cy="6.8"
                        rx="1.6"
                        ry="2.2"
                        transform="rotate(-10 9.3 6.8)"
                      />
                      <ellipse
                        cx="14.7"
                        cy="6.8"
                        rx="1.6"
                        ry="2.2"
                        transform="rotate(10 14.7 6.8)"
                      />
                      <ellipse cx="19" cy="10" rx="1.6" ry="2.1" transform="rotate(24 19 10)" />
                      <path
                        d="M7.4 15.4c1.4-1.6 2.5-3.5 4.6-3.5s3.2 1.9 4.6 3.5c1.7 2 1.6 4.6-.9 4.6-1.5 0-2.6-.8-3.7-.8s-2.2.8-3.7.8c-2.5 0-2.6-2.6-.9-4.6Z"
                      />
                    </svg>
                  }
                  @case ('refugio') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      focusable="false"
                    >
                      <path
                        d="M3 19.5V9l9-5 9 5v10.5H3Zm9-3.3-2.5-2.4a1.8 1.8 0 0 1 2.5-2.5 1.8 1.8 0 0 1 2.5 2.5L12 16.2Z"
                      />
                    </svg>
                  }
                  @default {
                    {{ enlace.icono }}
                  }
                }
              </span>
              <span>{{ enlace.nombre | traducir }}</span>
            </a>
          }
        }
      </nav>
    }
  `,
})
export class EstructuraComponent extends PaginaApi implements OnInit {
  readonly menuAbierto = signal(false);
  readonly puedeScrollIzq = signal(false);
  readonly puedeScrollDer = signal(false);
  private readonly botonMenu = viewChild<ElementRef<HTMLButtonElement>>('botonMenu');
  private readonly carrilInferior = viewChild<ElementRef<HTMLDivElement>>('carrilInferior');
  constructor() {
    super();
    effect(() => {
      this.enHistorial();
      this.enTratamiento();
      this.enEmergencia();
      this.mascotaActivaId();
      this.app.usuario();
      requestAnimationFrame(() => this.actualizarIndicadoresScroll());
    });
  }
  actualizarIndicadoresScroll() {
    const el = this.carrilInferior()?.nativeElement;
    if (!el) {
      this.puedeScrollIzq.set(false);
      this.puedeScrollDer.set(false);
      return;
    }
    this.puedeScrollIzq.set(el.scrollLeft > 4);
    this.puedeScrollDer.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }
  cerrarMenu(devolverFoco = false) {
    this.menuAbierto.set(false);
    if (devolverFoco) this.botonMenu()?.nativeElement.focus();
  }
  readonly idiomas = inject(ServicioIdioma);
  readonly tema = inject(ServicioTema);
  private readonly location = inject(Location);
  readonly tiposHistorial = tiposHistorial;
  private readonly urlActual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  readonly enHistorial = computed(() => {
    if (this.app.espacio() !== 'personal') return false;
    const tree = this.router.parseUrl(this.urlActual());
    const segs = tree.root.children['primary']?.segments.map((s) => s.path) ?? [];
    return segs[0] === 'historial';
  });
  readonly enTratamiento = computed(() => {
    if (this.app.espacio() !== 'personal' || !this.app.tratamientoActivo()) return false;
    const tree = this.router.parseUrl(this.urlActual());
    const segs = tree.root.children['primary']?.segments.map((s) => s.path) ?? [];
    return segs[0] === 'tratamientos';
  });
  readonly enEmergencia = computed(() => {
    if (!this.app.emergenciaActiva()) return false;
    const tree = this.router.parseUrl(this.urlActual());
    const segs = tree.root.children['primary']?.segments.map((s) => s.path) ?? [];
    return (
      segs[0] === 'emergencia' ||
      (segs[0] === 'mascotas' && segs[2] === 'emergencia') ||
      (segs[0] === 'refugio' && segs[3] === 'emergencia')
    );
  });
  private seqTratamiento = 0;
  private seqEmergencia = 0;
  private seqHistorial = 0;
  enviarAccionTratamiento(accion: 'atras' | 'pauta' | 'cerrar' | 'administrar' | 'dosis') {
    this.app.accionTratamiento.set({ accion, seq: ++this.seqTratamiento });
  }
  enviarAccionEmergencia(accion: 'atras' | 'ficha' | 'presentacion' | 'imprimir') {
    this.app.accionEmergencia.set({ accion, seq: ++this.seqEmergencia });
  }
  alPulsarFiltroHistorial(filtro: string) {
    if (this.app.historialEditando()) {
      this.app.accionHistorial.set({ accion: 'filtro', filtro, seq: ++this.seqHistorial });
      return;
    }
    this.app.filtroHistorial.set(filtro);
  }
  alPulsarAtrasHistorial() {
    if (this.app.historialEditando()) {
      this.app.accionHistorial.set({ accion: 'atras', seq: ++this.seqHistorial });
      return;
    }
    this.volverDesdeHistorial();
  }
  readonly mascotaActivaId = computed(() => {
    if (this.app.espacio() !== 'personal') return 0;
    const tree = this.router.parseUrl(this.urlActual());
    const segs = tree.root.children['primary']?.segments.map((s) => s.path) ?? [];
    if (segs[0] === 'mascotas' && segs[1] && /^\d+$/.test(segs[1])) {
      return Number(segs[1]);
    }
    if (segs[0] === 'historial' || segs[0] === 'tratamientos' || segs[0] === 'colaboradores') {
      return Number(tree.queryParams['mascota']) || this.app.mascotaSeleccionada() || 0;
    }
    if (segs[0] === 'calendario') {
      const id = Number(tree.queryParams['mascota']);
      return id > 0 ? id : 0;
    }
    return 0;
  });
  readonly enlacesInferiores = computed<
    Array<{
      ruta: string;
      nombre: string;
      icono: string;
      acento: 'marca' | 'historial' | 'tratamientos' | 'agenda';
      queryParams?: Record<string, number>;
    }>
  >(() => {
    const id = this.mascotaActivaId();
    if (id > 0) {
      return [
        { ruta: '/inicio', nombre: 'Inicio', icono: '⌂', acento: 'marca' },
        { ruta: `/mascotas/${id}`, nombre: 'Ficha', icono: 'huella', acento: 'marca' },
        {
          ruta: '/historial',
          nombre: 'Historial',
          icono: 'historial',
          acento: 'historial',
          queryParams: { mascota: id },
        },
        {
          ruta: '/tratamientos',
          nombre: 'Tratam.',
          icono: 'tratamientos',
          acento: 'tratamientos',
          queryParams: { mascota: id },
        },
        {
          ruta: '/calendario',
          nombre: 'Agenda',
          icono: '▦',
          acento: 'agenda',
          queryParams: { mascota: id },
        },
      ];
    }
    const globales = this.enlacesVisibles.map((e) => ({
      ...e,
      acento: (e.ruta === '/calendario' ? 'agenda' : 'marca') as 'agenda' | 'marca',
    }));
    return [
      ...globales.filter((e) => e.ruta !== '/inicio'),
      ...globales.filter((e) => e.ruta === '/inicio'),
    ];
  });
  readonly opcionesEnlaceActivo: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  readonly enlaces = [
    { ruta: '/inicio', nombre: 'Inicio', icono: '⌂' },
    { ruta: '/mascotas', nombre: 'Mascotas', icono: 'huella' },
    { ruta: '/calendario', nombre: 'Agenda', icono: '▦' },
    { ruta: '/refugio', nombre: 'Modo refugio', icono: 'refugio' },
    { ruta: '/cuenta', nombre: 'Cuenta', icono: '⚙' },
  ];
  get enlacesVisibles() {
    return this.enlaces.filter(
      (e) =>
        e.ruta === '/cuenta' ||
        (this.app.espacio() === 'refugio' ? e.ruta === '/refugio' : e.ruta !== '/refugio'),
    );
  }
  get iniciales() {
    return (this.app.usuario()?.nombre ?? 'Pet Care')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();
  }
  ngOnInit() {
    void this.app.inicializar();
  }
  salir() {
    void this.ejecutar(() => this.app.salir());
  }
  acentoHistorial(tipo: string) {
    if (tipo === 'consultas' || tipo === 'vacunas') return 'historial';
    if (tipo === 'desparasitaciones' || tipo === 'pesos') return 'tratamientos';
    if (tipo === 'alergias') return 'emergencia';
    return 'marca';
  }
  iconoHistorial(tipo: string) {
    const iconos: Record<string, string> = {
      consultas: '🩺',
      vacunas: '💉',
      desparasitaciones: '🛡',
      pesos: '⚖',
      alergias: '⚠',
      archivos: '📎',
      otros: '•',
    };
    return iconos[tipo] ?? '•';
  }
  volverDesdeHistorial() {
    this.app.filtroHistorial.set('');
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    const id = this.mascotaActivaId();
    void this.router.navigate(id > 0 ? ['/mascotas', id] : ['/mascotas']);
  }
  reintentar() {
    void this.ejecutar(async () => {
      await this.app.reintentar();
      window.location.reload();
    });
  }
}
