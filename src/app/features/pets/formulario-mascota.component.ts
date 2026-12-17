import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DatosFormulario, MascotaApi } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { normalizarMascota } from './campos-mascota';
import { FichaFormularioComponent } from './ficha-formulario.component';
@Component({
  imports: [RouterLink, FichaFormularioComponent, EstadoPaginaComponent, TraducirPipe],
  template: `
    <a class="volver" routerLink="/mascotas">{{ '← Mis mascotas' | traducir }}</a>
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
        (cancelar)="router.navigate(['/mascotas'])"
      />
    </section>
  `,
})
export class FormularioMascotaComponent extends PaginaApi {
  valores: DatosFormulario = {
    precision_nacimiento: 'desconocida',
    esterilizacion: 'desconocido',
    sexo: 'desconocido',
  };
  guardar(d: DatosFormulario) {
    void this.ejecutar(async () => {
      const m = await this.api.enviar<MascotaApi>('POST', 'mascotas', normalizarMascota(d));
      await this.app.recargarMascotas();
      this.app.mascotaSeleccionada.set(m.id);
      await this.router.navigate(['/mascotas', m.id]);
    });
  }
}
