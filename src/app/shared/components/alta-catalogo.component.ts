import { Component, computed, input, output } from '@angular/core';
import { EstadoPaginaComponent } from './estado-pagina.component';
import { Campo, FormularioCamposComponent } from './formulario-campos.component';
import { PaginaApi } from './pagina-api';
import { DatosFormulario } from '../models/api';
import { formatosMedicamento } from '../models/catalogos';
import { TraducirPipe } from '../pipes/traducir.pipe';

export type TipoCatalogo = 'especies' | 'razas' | 'medicamentos';
export interface AltaCatalogo {
  tipo: TipoCatalogo;
  especie?: number;
}

@Component({
  selector: 'app-alta-catalogo',
  imports: [EstadoPaginaComponent, FormularioCamposComponent, TraducirPipe],
  template: `
    <section class="panel bloque" aria-labelledby="alta-catalogo-titulo">
      <h2 id="alta-catalogo-titulo">{{ titulo() | traducir }}</h2>
      <p>{{ 'La entrada quedará disponible en el catálogo local.' | traducir }}</p>
      <app-estado [error]="error()" />
      <app-formulario
        [campos]="campos()"
        [valores]="vacio"
        [ocupado]="ocupado()"
        (guardar)="guardar($event)"
        (cancelar)="cancelar.emit()"
      />
    </section>
  `,
})
export class AltaCatalogoComponent extends PaginaApi {
  readonly alta = input.required<AltaCatalogo>();
  readonly creado = output<number>();
  readonly cancelar = output();
  readonly vacio = {};
  readonly titulo = computed(
    () =>
      ({ especies: 'Añadir especie', razas: 'Añadir raza', medicamentos: 'Nuevo medicamento' })[
        this.alta().tipo
      ],
  );
  readonly campos = computed<Campo[]>(() => [
    {
      clave: 'nombre',
      etiqueta: this.alta().tipo === 'medicamentos' ? 'Nombre comercial' : 'Nombre',
      requerido: true,
      max: 100,
    },
    ...(this.alta().tipo === 'medicamentos'
      ? ([
          { clave: 'principio_activo', etiqueta: 'Principio activo', max: 100 },
          {
            clave: 'formato',
            etiqueta: 'Formato',
            tipo: 'select',
            requerido: true,
            opciones: formatosMedicamento.map((valor) => ({ valor, etiqueta: valor })),
          },
          {
            clave: 'unidades_por_envase',
            etiqueta: 'Unidades orientativas por envase',
            tipo: 'number',
            min: 0.001,
            max: 999999,
            paso: 0.001,
          },
        ] as Campo[])
      : []),
  ]);
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      const { tipo, especie } = this.alta();
      const r = await this.api.enviar<{ id: number }>('POST', tipo, {
        ...datos,
        ...(especie ? { especie_id: especie } : {}),
      });
      await this.app.recargarCatalogos();
      this.creado.emit(r.id);
    });
  }
}
