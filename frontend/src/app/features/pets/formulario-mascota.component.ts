import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DatosFormulario, MascotaApi } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { normalizarMascota } from './campos-mascota';
import { FichaFormularioComponent } from './ficha-formulario.component';
@Component({
  imports: [FichaFormularioComponent, EstadoPaginaComponent, TraducirPipe],
  template: `
    <button type="button" class="boton pequeno" style="margin-bottom: 12px" (click)="volver()">
      ← {{ 'Atrás' | traducir }}
    </button>
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Presenta a tu mascota' | traducir }}</h1>
        <p>
          {{ 'Nombre y especie son lo esencial. Completa el resto cuando quieras.' | traducir }}
        </p>
      </div>
    </div>
    <app-estado [error]="error()" [ocupado]="ocupado()" />
    <section class="panel">
      <app-ficha-formulario
        [valores]="valores"
        [ocupado]="ocupado()"
        etiquetaGuardar="Añadir mascota"
        (guardar)="guardar($event)"
        (cancelar)="volver()"
      />
    </section>
  `,
})
export class FormularioMascotaComponent extends PaginaApi {
  private readonly location = inject(Location);
  valores: DatosFormulario = {
    precision_nacimiento: 'desconocida',
    esterilizacion: 'desconocido',
    sexo: 'desconocido',
  };
  volver() {
    if (window.history.length > 1) this.location.back();
    else void this.router.navigate(['/mascotas']);
  }
  guardar(d: DatosFormulario) {
    void this.ejecutar(async () => {
      const m = await this.api.enviar<MascotaApi>('POST', 'mascotas', normalizarMascota(d));
      await this.app.recargarMascotas();
      this.app.mascotaSeleccionada.set(m.id);
      await this.router.navigate(['/mascotas', m.id]);
    });
  }
}
