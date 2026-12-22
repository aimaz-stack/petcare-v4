import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaginaApi } from '../../shared/components/pagina-api';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { Evento, fechaLocal, Tratamiento } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { EstadisticasComponent } from './estadisticas.component';
@Component({
  imports: [
    RouterLink,
    EstadoPaginaComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
    EstadisticasComponent,
  ],
  template: `
    <div class="titulo-pagina">
      <div>
        <p class="sobrelinea">{{ 'TU DÍA, DE UN VISTAZO' | traducir }}</p>
        <h1>{{ 'Un poco de cuidado,' | traducir }}<br />{{ 'mucho bienestar.' | traducir }}</h1>
        <p>{{ 'Todo preparado para cuidar de quienes más quieres.' | traducir }}</p>
      </div>
      <a class="boton primario" routerLink="/mascotas">{{ 'Mis mascotas' | traducir }}</a>
    </div>
    <app-estado [error]="error()" [ocupado]="ocupado()" />
    <section class="bienvenida">
      <div>
        <span class="insignia clara">{{ 'EN BUENAS MANOS' | traducir }}</span>
        <h2>{{ 'Pequeños gestos.' | traducir }}<br />{{ 'Grandes compañeros.' | traducir }}</h2>
        <p>{{ 'Sus rutinas, su salud y las personas que los cuidan.' | traducir }}</p>
        <a routerLink="/calendario">{{ 'Ver mi agenda' | traducir }} ↗</a>
      </div>
      <div class="ilustracion" aria-hidden="true">
        <span class="circulo uno"></span><span class="animal">🐕</span
        ><span class="corazon">♡</span>
      </div>
    </section>
    <section class="metricas">
      <article>
        <span class="metrica-icono verde">♧</span>
        <div>
          <p>{{ 'Mis mascotas' | traducir }}</p>
          <strong>{{ app.mascotas().length }}</strong>
        </div>
      </article>
      <article>
        <span class="metrica-icono melocoton">◷</span>
        <div>
          <p>{{ 'Cuidados pendientes' | traducir }}</p>
          <strong>{{ eventos().length }}</strong>
        </div>
      </article>
      <article>
        <span class="metrica-icono lila">⊕</span>
        <div>
          <p>{{ 'Tratamientos activos' | traducir }}</p>
          <strong>{{ tratamientos() }}</strong>
          @if (avisosReposicion()) {
            <a
              class="aviso-error"
              routerLink="/tratamientos"
              [queryParams]="{ mascota: primerAvisoMascota() }"
              style="display: inline-block; margin-top: 6px; font-size: 12px"
            >
              {{ 'Aviso de reposición' | traducir }} ({{ avisosReposicion() }})
            </a>
          }
        </div>
      </article>
    </section>
    <div class="rejilla-panel">
      <section class="panel">
        <div class="titulo-seccion">
          <h2>{{ 'Próximos cuidados' | traducir }}</h2>
          <a routerLink="/calendario">{{ 'Ver todos ↗' | traducir }}</a>
        </div>
        @for (e of eventos().slice(0, 8); track e.clave) {
          <a class="actividad" routerLink="/calendario"
            ><div class="actividad-texto">
              <strong>{{ e.titulo }}</strong
              ><small>{{ e.mascota_nombre }} · {{ e.fecha }} · {{ e.estado | traducir }}</small>
            </div>
            <span>↗</span></a
          >
        } @empty {
          <p class="vacio">{{ 'No hay cuidados pendientes en este intervalo.' | traducir }}</p>
        }
      </section>
      <section class="panel">
        <h2>{{ 'Tu pequeña familia' | traducir }}</h2>
        @for (m of app.mascotas().slice(0, 5); track m.id) {
          <a class="fila-mascota" [routerLink]="['/mascotas', m.id]"
            ><span class="avatar-mascota">
              @if (m.foto_url) {
                <img [src]="m.foto_url" [alt]="m.nombre" />
              } @else {
                🐾
              }
            </span>
            <div>
              <strong>{{ m.nombre }}</strong
              ><small>{{ m.permiso | traducir }}</small>
            </div>
            <span class="flecha">↗</span></a
          >
        } @empty {
          <p class="vacio">
            {{
              'Añade una mascota o introduce un código en Colaboradores para empezar.' | traducir
            }}
          </p>
        }
      </section>
    </div>
    <p class="fecha-pie">{{ hoy | fechaLocalizada: 'fullDate' }}</p>
    @if (app.mascotas().length) {
      <section class="bloque"><app-estadisticas [resumen]="true" /></section>
    }
  `,
})
export class InicioComponent extends PaginaApi implements OnInit {
  readonly hoy = new Date();
  readonly eventos = signal<Evento[]>([]);
  readonly tratamientos = signal(0);
  readonly avisosReposicion = signal(0);
  readonly primerAvisoMascota = signal(0);
  ngOnInit() {
    if (this.app.conectado())
      void this.ejecutar(async () => {
        const [agenda, tratamientos] = await Promise.all([
          this.api.get<{ eventos: Evento[] }>(
            `calendario?desde=${fechaLocal()}&hasta=${fechaLocal(new Date(Date.now() + 7 * 86400000))}&incluir_atrasados=1&zona_horaria=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`,
          ),
          Promise.all(
            this.app
              .mascotas()
              .map((m) => this.api.get<Tratamiento[]>(`mascotas/${m.id}/tratamientos`)),
          ),
        ]);
        const hoy = fechaLocal();
        this.eventos.set(
          agenda.eventos.filter(
            (e) =>
              e.estado === 'pendiente_confirmacion' ||
              (e.fecha >= hoy && ['pendiente', 'programada', 'atrasada'].includes(e.estado)),
          ),
        );
        const activos = tratamientos.flat().filter((t) => t.estado === 'en_curso');
        this.tratamientos.set(activos.length);
        const conAlerta = activos.filter(
          (t) =>
            t.resumen_stock &&
            (t.resumen_stock.alerta || t.resumen_stock.unidades_disponibles <= 0),
        );
        this.avisosReposicion.set(conAlerta.length);
        this.primerAvisoMascota.set(conAlerta[0]?.mascota_id ?? 0);
      });
  }
}
