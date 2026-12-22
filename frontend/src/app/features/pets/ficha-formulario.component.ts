import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { ServicioAplicacion } from '../../core/services/servicio-aplicacion';
import {
  AltaCatalogo,
  AltaCatalogoComponent,
} from '../../shared/components/alta-catalogo.component';
import { FormularioCamposComponent } from '../../shared/components/formulario-campos.component';
import { DatosFormulario } from '../../shared/models/api';
import { camposMascota } from './campos-mascota';

@Component({
  selector: 'app-ficha-formulario',
  imports: [AltaCatalogoComponent, FormularioCamposComponent],
  template: `
    @if (alta(); as configuracion) {
      <app-alta-catalogo
        [alta]="configuracion"
        (creado)="seleccionar($event)"
        (cancelar)="alta.set(null)"
      />
    }
    <app-formulario
      [campos]="campos()"
      [valores]="valores()"
      [ocupado]="ocupado() || !!alta()"
      [etiquetaGuardar]="etiquetaGuardar()"
      (accionCampo)="abrir($event)"
      (guardar)="guardar.emit($event)"
      (cancelar)="cancelar.emit()"
    />
  `,
})
export class FichaFormularioComponent {
  private readonly app = inject(ServicioAplicacion);
  private readonly formulario = viewChild.required(FormularioCamposComponent);
  readonly valores = input.required<DatosFormulario>();
  readonly ocupado = input(false);
  readonly etiquetaGuardar = input('Guardar');
  readonly guardar = output<DatosFormulario>();
  readonly cancelar = output();
  readonly alta = signal<AltaCatalogo | null>(null);
  readonly campos = computed(() => camposMascota(this.app.especies(), this.app.razas()));
  abrir(evento: { clave: string; datos: DatosFormulario }) {
    this.alta.set(
      evento.clave === 'especie_id'
        ? { tipo: 'especies' }
        : { tipo: 'razas', especie: Number(evento.datos['especie_id']) },
    );
  }
  seleccionar(id: number) {
    this.formulario().cambiarCampo(this.alta()?.tipo === 'especies' ? 'especie_id' : 'raza_id', id);
    this.alta.set(null);
  }
}
