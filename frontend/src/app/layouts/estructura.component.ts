import { TraducirPipe } from '../shared/pipes/traducir.pipe';
import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { ServicioIdioma } from '../core/services/servicio-idioma';
import { ServicioTema } from '../core/services/servicio-tema';
import { PaginaApi } from '../shared/components/pagina-api';
import { EstadoPaginaComponent } from '../shared/components/estado-pagina.component';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-estructura',
  imports: [TraducirPipe, RouterLink, RouterLinkActive, RouterOutlet, EstadoPaginaComponent],
  template: `
    <a class="salto" href="#contenido">{{ 'Saltar al contenido' | traducir }}</a>
    <aside class="barra" [class.menu-abierto]="menuAbierto()" (keydown.escape)="cerrarMenu(true)">
      <a class="marca" [routerLink]="app.espacio() === 'refugio' ? '/refugio' : '/inicio'"
        ><span class="simbolo">✣</span> PetCare<span class="punto">.</span></a
      >
      @if (app.usuario() && app.espacio() === 'personal') {
        <a
          class="boton acceso-emergencia"
          routerLink="/emergencia"
          (click)="cerrarMenu()"
          routerLinkActive="seleccionado"
          ariaCurrentWhenActive="page"
        >
          <span aria-hidden="true">✚</span> {{ 'Emergencia veterinaria' | traducir }}
        </a>
      }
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
        <span class="lema-cabecera">{{ 'Un hogar para sus cuidados' | traducir }}</span>
        <div class="controles-cabecera">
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
  `,
})
export class EstructuraComponent extends PaginaApi implements OnInit {
  readonly menuAbierto = signal(false);
  private readonly botonMenu = viewChild<ElementRef<HTMLButtonElement>>('botonMenu');
  cerrarMenu(devolverFoco = false) {
    this.menuAbierto.set(false);
    if (devolverFoco) this.botonMenu()?.nativeElement.focus();
  }
  readonly idiomas = inject(ServicioIdioma);
  readonly tema = inject(ServicioTema);
  readonly opcionesEnlaceActivo: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  readonly enlaces = [
    { ruta: '/inicio', nombre: 'Panel de inicio', icono: '⌂' },
    { ruta: '/mascotas', nombre: 'Mis mascotas', icono: 'huella' },
    { ruta: '/historial', nombre: 'Historial veterinario', icono: '▤' },
    { ruta: '/tratamientos', nombre: 'Tratamientos', icono: '⊕' },
    { ruta: '/calendario', nombre: 'Calendario', icono: '▦' },
    { ruta: '/colaboradores', nombre: 'Colaboradores', icono: 'personas' },
    { ruta: '/refugio', nombre: 'Modo refugio', icono: 'refugio' },
    { ruta: '/cuenta', nombre: 'Mi cuenta', icono: '⚙' },
    { ruta: '/ayuda', nombre: 'Ayuda', icono: '?' },
  ];
  get enlacesVisibles() {
    return this.enlaces.filter(
      (e) =>
        ['/cuenta', '/ayuda'].includes(e.ruta) ||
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
  reintentar() {
    void this.ejecutar(async () => {
      await this.app.reintentar();
      window.location.reload();
    });
  }
}
