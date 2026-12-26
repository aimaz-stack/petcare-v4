import { Location } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { PaginaApi } from '../../shared/components/pagina-api';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { ColaboracionPapelera, MascotaApi } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
@Component({
  imports: [EstadoPaginaComponent, TraducirPipe, FechaLocalizadaPipe],
  template: `
    <button type="button" class="boton pequeno" style="margin-bottom: 12px" (click)="volver()">
      ← {{ 'Atrás' | traducir }}
    </button>
    <h1>{{ 'Papelera' | traducir }}</h1>
    <p>{{ 'Puedes restaurar la mascota durante 30 días.' | traducir }}</p>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    <section class="panel">
      @for (m of mascotas(); track m.id) {
        <article class="actividad">
          <div style="display: flex; align-items: center; gap: 14px; min-width: 0">
            <span class="avatar-mascota">
              @if (m.foto_url) {
                <img [src]="m.foto_url" [alt]="m.nombre" />
              } @else {
                🐾
              }
            </span>
            <div class="actividad-texto">
              <strong>{{ m.nombre }}</strong
              ><small>{{ m.eliminado_en! | fechaLocalizada: 'medium' }}</small>
            </div>
          </div>
          <button class="boton" [disabled]="!m.restaurable || ocupado()" (click)="restaurar(m.id)">
            {{ (m.restaurable ? 'Restaurar' : 'Plazo agotado') | traducir }}
          </button>
        </article>
      } @empty {
        <p class="vacio">{{ 'La papelera está vacía.' | traducir }}</p>
      }
    </section>
    @if (colaboraciones().length) {
      <section class="panel bloque">
        <h2>{{ 'Colaboraciones eliminadas' | traducir }}</h2>
        @for (c of colaboraciones(); track c.mascota_id + ':' + c.usuario_id) {
          <article class="actividad">
            <div style="display: flex; align-items: center; gap: 14px; min-width: 0">
              <span class="avatar-mascota">
                @if (c.mascota_foto_url) {
                  <img [src]="c.mascota_foto_url" [alt]="c.mascota_nombre" />
                } @else {
                  🐾
                }
              </span>
              <div class="actividad-texto">
                <strong
                  >{{ c.mascota_nombre }} ·
                  {{ (c.es_propia ? 'Tu colaboración' : c.nombre) | traducir }}</strong
                ><small>{{ c.eliminado_en! | fechaLocalizada: 'medium' }}</small>
              </div>
            </div>
            <button
              class="boton"
              [disabled]="!c.restaurable || ocupado()"
              (click)="restaurarColaboracion(c)"
            >
              {{ (c.restaurable ? 'Restaurar' : 'Plazo agotado') | traducir }}
            </button>
          </article>
        }
      </section>
    }
  `,
})
export class PapeleraComponent extends PaginaApi implements OnInit {
  private readonly location = inject(Location);
  readonly mascotas = signal<MascotaApi[]>([]);
  readonly colaboraciones = signal<ColaboracionPapelera[]>([]);
  volver() {
    if (window.history.length > 1) this.location.back();
    else void this.router.navigate(['/mascotas']);
  }
  ngOnInit() {
    if (this.app.conectado()) void this.ejecutar(() => this.cargar());
  }
  async cargar() {
    const [mascotas, colaboraciones] = await Promise.all([
      this.api.get<MascotaApi[]>('papelera'),
      this.api.get<ColaboracionPapelera[]>('papelera/colaboraciones'),
    ]);
    this.mascotas.set(mascotas);
    this.colaboraciones.set(colaboraciones);
  }
  restaurar(id: number) {
    void this.ejecutar(async () => {
      await this.api.enviar('POST', `mascotas/${id}/restaurar`);
      await Promise.all([this.cargar(), this.app.recargarMascotas()]);
    }, 'Mascota restaurada.');
  }
  restaurarColaboracion(c: ColaboracionPapelera) {
    void this.ejecutar(async () => {
      await this.api.enviar(
        'POST',
        `mascotas/${c.mascota_id}/colaboradores/${c.usuario_id}/restaurar`,
      );
      await Promise.all([this.cargar(), this.app.recargarMascotas()]);
    }, 'Colaboración restaurada.');
  }
}
