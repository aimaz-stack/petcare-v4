import { Component, computed, input, output, signal } from '@angular/core';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DatosFormulario, Tratamiento } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';

@Component({
  selector: 'app-stock-tratamiento',
  imports: [EstadoPaginaComponent, FormularioCamposComponent, TraducirPipe, FechaLocalizadaPipe],
  template: `
    @if (tratamiento().medicamento; as med) {
      <div class="bloque stock-tratamiento">
        <p>
          <strong>{{ med.nombre }}</strong> · {{ med.formato | traducir }}
        </p>
        @if (tratamiento().resumen_stock; as resumen) {
          <p>
            <strong
              >{{ 'Stock disponible' | traducir }}: {{ resumen.unidades_disponibles }}
              {{ med.formato | traducir }}</strong
            >
          </p>
          @if (resumen.unidades_disponibles < 0) {
            <p class="aviso-error">
              {{ 'El saldo es negativo. Revisa el inventario registrado.' | traducir }}
            </p>
          }
          @if (resumen.alerta) {
            <p class="aviso-error">{{ 'Aviso de reposición' | traducir }}</p>
          }
          @if (resumen.fecha_agotamiento_estimada; as fecha) {
            <p>
              {{ 'Agotamiento estimado' | traducir }}: {{ fecha | fechaLocalizada: 'mediumDate' }}
            </p>
          }
          @if (resumen.fecha_aviso; as fecha) {
            <p>
              {{ 'Fecha del aviso de compra' | traducir }}:
              {{ fecha | fechaLocalizada: 'mediumDate' }}
            </p>
          }
          @if (
            editable() &&
            tratamiento().estado === 'en_curso' &&
            !abierto() &&
            !(abrir() && !ocultado())
          ) {
            <div class="bloque">
              <button
                type="button"
                class="boton pequeno"
                [class.primario]="resumen.alerta || resumen.unidades_disponibles <= 0"
                (click)="abierto.set(true)"
              >
                {{ 'Cambiar stock' | traducir }}
              </button>
              <app-estado [aviso]="aviso()" />
            </div>
          }
          <details>
            <summary>{{ 'Historial de stock' | traducir }}</summary>
            <ul>
              @for (m of movimientos(); track m.id) {
                <li>
                  {{ m.fecha | fechaLocalizada: 'medium' }} · {{ m.motivo | traducir }} ·
                  {{ m.cantidad > 0 ? '+' : '' }}{{ m.cantidad }} · {{ m.autor }}
                </li>
              }
            </ul>
          </details>
        } @else {
          <p>{{ 'Stock sin configurar' | traducir }}</p>
          @if (
            editable() &&
            tratamiento().estado === 'en_curso' &&
            !abierto() &&
            !(abrir() && !ocultado())
          ) {
            <button type="button" class="boton pequeno bloque" (click)="abierto.set(true)">
              {{ 'Configurar stock' | traducir }}
            </button>
          }
        }
        @if (
          editable() &&
          tratamiento().estado === 'en_curso' &&
          (abierto() || (abrir() && !ocultado()))
        ) {
          <div class="bloque">
            <app-estado [error]="error()" [aviso]="aviso()" />
            <app-formulario
              [campos]="campos()"
              [valores]="valores()"
              [ocupado]="ocupado()"
              (guardar)="guardar($event)"
              (cancelar)="ocultar()"
            />
          </div>
        }
      </div>
    }
  `,
})
export class StockTratamientoComponent extends PaginaApi {
  readonly tratamiento = input.required<Tratamiento>();
  readonly ruta = input.required<string>();
  readonly editable = input(false);
  readonly abrir = input(false);
  readonly actualizado = output<Tratamiento>();
  readonly abierto = signal(false);
  readonly ocultado = signal(false);
  readonly movimientos = computed(() =>
    [...(this.tratamiento().stock?.movimientos ?? [])].reverse(),
  );
  readonly valores = computed<DatosFormulario>(() => {
    const tratamiento = this.tratamiento(),
      dias = tratamiento.stock?.dias_antelacion_aviso;
    return {
      unidades: tratamiento.stock
        ? (tratamiento.resumen_stock?.unidades_disponibles ?? 0)
        : (tratamiento.medicamento?.unidades_por_envase ?? 0),
      aviso: dias != null,
      dias_antelacion_aviso: dias ?? 5,
    };
  });
  readonly campos = computed<Campo[]>(() => [
    {
      clave: 'unidades',
      etiqueta: 'Unidades disponibles ahora',
      tipo: 'number',
      requerido: true,
      min: 0,
      max: 999999,
      paso: 0.001,
    },
    { clave: 'aviso', etiqueta: 'Activar aviso de compra', tipo: 'checkbox' },
    {
      clave: 'dias_antelacion_aviso',
      etiqueta: 'Días de antelación',
      tipo: 'number',
      requerido: true,
      min: 0,
      max: 365,
      paso: 1,
      visible: (d) => d['aviso'] === true,
    },
  ]);
  ocultar() {
    this.abierto.set(false);
    this.ocultado.set(true);
  }
  guardar(d: DatosFormulario) {
    void this.ejecutar(async () => {
      const t = await this.api.enviar<Tratamiento>('POST', `${this.ruta()}/stock`, d);
      this.actualizado.emit(t);
      this.ocultar();
    }, 'Stock actualizado.');
  }
}
