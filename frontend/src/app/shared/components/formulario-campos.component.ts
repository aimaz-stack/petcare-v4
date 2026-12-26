import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  input,
  OnChanges,
  output,
  viewChild,
} from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { DatosFormulario, ValorCampo } from '../models/api';
import { TraducirPipe } from '../pipes/traducir.pipe';
import { aceptarArchivos, validarArchivo } from '../models/archivos';

export interface Campo {
  clave: string;
  etiqueta: string;
  tipo?:
    | 'text'
    | 'email'
    | 'password'
    | 'checkbox'
    | 'number'
    | 'date'
    | 'datetime-local'
    | 'time'
    | 'textarea'
    | 'select'
    | 'dias'
    | 'horarios'
    | 'archivo';
  opciones?: { valor: string | number; etiqueta: string }[];
  opcionesDinamicas?: (datos: DatosFormulario) => { valor: string | number; etiqueta: string }[];
  limpiarAlCambiar?: string[];
  accion?: string;
  activarAccion?: (datos: DatosFormulario) => boolean;
  requerido?: boolean;
  min?: number | string;
  max?: number | string;
  paso?: number;
  ayuda?: string;
  visible?: (datos: DatosFormulario) => boolean;
  autocomplete?: string;
}
@Component({
  selector: 'app-formulario',
  imports: [FormsModule, TraducirPipe],
  template: `<form
    class="formulario-datos"
    #form="ngForm"
    #formEl
    (ngSubmit)="!ocupado() && form.valid && guardar.emit(datos)"
    [attr.aria-busy]="ocupado()"
  >
    @for (c of campos(); track c.clave) {
      @if (!c.visible || c.visible(datos)) {
        <div
          class="campo"
          [class.ancho]="
            c.tipo === 'textarea' ||
            c.tipo === 'dias' ||
            c.tipo === 'horarios' ||
            c.tipo === 'archivo'
          "
        >
          @if (c.tipo !== 'checkbox') {
            <div class="rotulo-campo">
              <label [for]="prefijo() + c.clave"
                >{{ c.etiqueta | traducir }}
                @if (c.requerido) {
                  <span aria-hidden="true">*</span>
                }
              </label>
              @if (c.accion && (!c.activarAccion || c.activarAccion(datos))) {
                <button
                  class="enlace-boton"
                  type="button"
                  [disabled]="ocupado()"
                  (click)="accionCampo.emit({ clave: c.clave, datos: { ...datos } })"
                >
                  {{ c.accion | traducir }}
                </button>
              }
            </div>
          }
          @switch (c.tipo) {
            @case ('checkbox') {
              <label class="opcion-check"
                ><input
                  type="checkbox"
                  [id]="prefijo() + c.clave"
                  [name]="c.clave"
                  [attr.name]="c.clave"
                  [(ngModel)]="datos[c.clave]"
                  [disabled]="ocupado()"
                />{{ c.etiqueta | traducir }}</label
              >
            }
            @case ('password') {
              <div class="entrada-contrasena">
                <input
                  [id]="prefijo() + c.clave"
                  [name]="c.clave"
                  [attr.name]="c.clave"
                  [type]="visibles.has(c.clave) ? 'text' : 'password'"
                  [(ngModel)]="datos[c.clave]"
                  [required]="c.requerido ?? false"
                  [attr.maxlength]="c.max ?? null"
                  [autocomplete]="
                    c.autocomplete ??
                    (c.clave === 'contrasena_actual' ? 'current-password' : 'new-password')
                  "
                  [attr.aria-describedby]="c.ayuda ? prefijo() + c.clave + '-ayuda' : null"
                  [disabled]="ocupado()"
                /><button
                  type="button"
                  class="enlace-boton"
                  [attr.aria-controls]="prefijo() + c.clave"
                  [attr.aria-pressed]="visibles.has(c.clave)"
                  [attr.aria-label]="
                    (visibles.has(c.clave) ? 'Ocultar contraseña' : 'Mostrar contraseña') | traducir
                  "
                  (click)="alternarVisibilidad(c.clave)"
                >
                  {{ (visibles.has(c.clave) ? 'Ocultar' : 'Mostrar') | traducir }}
                </button>
              </div>
            }
            @case ('select') {
              <select
                [id]="prefijo() + c.clave"
                [name]="c.clave"
                [attr.name]="c.clave"
                [ngModel]="datos[c.clave] ?? null"
                (ngModelChange)="cambiarCampo(c.clave, $event)"
                [required]="c.requerido ?? false"
                [disabled]="ocupado()"
              >
                <option [ngValue]="null">{{ 'Seleccionar' | traducir }}</option>
                @for (o of c.opcionesDinamicas?.(datos) ?? c.opciones ?? []; track o.valor) {
                  <option [ngValue]="o.valor">{{ o.etiqueta | traducir }}</option>
                }
              </select>
            }
            @case ('textarea') {
              <textarea
                [id]="prefijo() + c.clave"
                [name]="c.clave"
                [attr.name]="c.clave"
                [(ngModel)]="datos[c.clave]"
                [required]="c.requerido ?? false"
                [attr.maxlength]="c.max ?? 5000"
                rows="3"
              ></textarea>
            }
            @case ('dias') {
              <div class="dias-semana">
                @for (dia of dias; track dia.valor) {
                  <label
                    ><input
                      type="checkbox"
                      [checked]="incluye(c.clave, dia.valor)"
                      (change)="alternar(c.clave, dia.valor)"
                    />{{ dia.etiqueta | traducir }}</label
                  >
                }
              </div>
            }
            @case ('horarios') {
              <div class="horarios">
                @for (hora of horas(c.clave); track $index; let i = $index) {
                  <div class="fila-horario">
                    <input
                      type="time"
                      [attr.aria-label]="'Hora' | traducir"
                      [value]="hora"
                      (change)="cambiarHora(c.clave, i, $any($event.target).value)"
                      required
                    /><button type="button" class="boton pequeno" (click)="quitarHora(c.clave, i)">
                      {{ 'Quitar' | traducir }}
                    </button>
                  </div>
                }
                <button type="button" class="boton pequeno" (click)="anadirHora(c.clave)">
                  {{ 'Añadir horario' | traducir }}
                </button>
              </div>
            }
            @case ('archivo') {
              <div class="campo-archivo">
                @if (datos[c.clave + '_nombre']) {
                  <span>📎 {{ datos[c.clave + '_nombre'] }}</span>
                }
                <input
                  [id]="prefijo() + c.clave"
                  type="file"
                  [accept]="aceptar"
                  [disabled]="ocupado()"
                  (change)="leerArchivo(c.clave, $event)"
                /><input
                  type="hidden"
                  [name]="c.clave + '_url'"
                  [(ngModel)]="datos[c.clave + '_url']"
                  [required]="c.requerido ?? false"
                />
                @if (errorArchivo) {
                  <small class="error-campo" role="alert">{{ errorArchivo | traducir }}</small>
                }
              </div>
            }
            @default {
              <input
                [id]="prefijo() + c.clave"
                [name]="c.clave"
                [attr.name]="c.clave"
                [type]="c.tipo ?? 'text'"
                [(ngModel)]="datos[c.clave]"
                [required]="c.requerido ?? false"
                [attr.min]="c.min ?? null"
                [attr.max]="c.tipo === 'number' ? (c.max ?? null) : null"
                [attr.maxlength]="c.tipo !== 'number' ? (c.max ?? null) : null"
                [attr.step]="c.paso ?? (c.tipo === 'number' ? 1 : null)"
                [autocomplete]="c.autocomplete ?? 'off'"
                [attr.aria-describedby]="c.ayuda ? prefijo() + c.clave + '-ayuda' : null"
                [disabled]="ocupado()"
              />
            }
          }
          @if (c.ayuda) {
            <small [id]="prefijo() + c.clave + '-ayuda'">{{ c.ayuda | traducir }}</small>
          }
        </div>
      }
    }
    <div class="acciones-formulario ancho">
      @if (mostrarCancelar()) {
        <button type="button" class="boton" [disabled]="ocupado()" (click)="cancelar.emit()">
          {{ 'Cancelar' | traducir }}
        </button>
      }
      <button
        class="boton"
        [class.primario]="!peligro()"
        [class.peligro]="peligro()"
        type="submit"
        [disabled]="ocupado() || form.invalid"
      >
        {{ (ocupado() ? 'Guardando…' : etiquetaGuardar()) | traducir }}
      </button>
    </div>
  </form>`,
})
export class FormularioCamposComponent implements OnChanges {
  readonly campos = input.required<Campo[]>();
  readonly valores = input<DatosFormulario>({});
  readonly ocupado = input(false);
  readonly mostrarCancelar = input(true);
  readonly peligro = input(false);
  readonly visibles = new Set<string>();
  private static secuencia = 0;
  readonly etiquetaGuardar = input('Guardar');
  readonly prefijo = input('form-' + ++FormularioCamposComponent.secuencia + '-');
  readonly guardar = output<DatosFormulario>();
  readonly cancelar = output();
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');
  private readonly ngForm = viewChild<NgForm>('form');
  enviar(): boolean {
    if (this.ocupado() || this.ngForm()?.invalid) {
      this.formEl()?.nativeElement.reportValidity();
      return false;
    }
    this.guardar.emit(this.datos);
    return true;
  }
  datos: DatosFormulario = {};
  readonly accionCampo = output<{ clave: string; datos: DatosFormulario }>();
  readonly cambioCampo = output<{ clave: string; valor: ValorCampo }>();
  readonly dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map(
    (etiqueta, i) => ({ etiqueta, valor: i + 1 }),
  );
  ngOnChanges(cambios: import('@angular/core').SimpleChanges) {
    if (cambios['valores']) {
      this.datos = structuredClone(this.valores());
      this.visibles.clear();
    }
  }
  cambiarCampo(clave: string, valor: ValorCampo) {
    if (valor === this.datos[clave]) return;
    this.datos[clave] = valor;
    for (const dependiente of this.campos().find((c) => c.clave === clave)?.limpiarAlCambiar ?? [])
      this.datos[dependiente] = null;
    this.cambioCampo.emit({ clave, valor });
  }
  readonly aceptar = aceptarArchivos;
  errorArchivo = '';
  private readonly cambios = inject(ChangeDetectorRef);
  async leerArchivo(clave: string, evento: Event) {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    const cabecera = new Uint8Array(await archivo.slice(0, 16).arrayBuffer());
    const resultado = validarArchivo(archivo.name, archivo.size, cabecera);
    if ('error' in resultado) {
      this.errorArchivo = resultado.error;
      entrada.value = '';
      this.cambios.markForCheck();
      return;
    }
    const url = await new Promise<string>((ok, ko) => {
      const lector = new FileReader();
      lector.onload = () => ok(String(lector.result));
      lector.onerror = ko;
      lector.readAsDataURL(archivo);
    });
    this.errorArchivo = '';
    this.datos[clave + '_nombre'] = archivo.name;
    this.datos[clave + '_tipo'] = resultado.mime;
    this.datos[clave + '_url'] = `data:${resultado.mime};base64,${url.slice(url.indexOf(',') + 1)}`;
    this.cambios.markForCheck();
  }
  alternarVisibilidad(clave: string) {
    if (this.visibles.has(clave)) this.visibles.delete(clave);
    else this.visibles.add(clave);
  }
  incluye(clave: string, valor: number) {
    return Array.isArray(this.datos[clave]) && this.datos[clave].includes(valor);
  }
  alternar(clave: string, valor: number) {
    const lista = (this.datos[clave] ?? []) as number[];
    this.datos[clave] = lista.includes(valor)
      ? lista.filter((v) => v !== valor)
      : [...lista, valor];
  }
  horas(clave: string): string[] {
    return (this.datos[clave] ?? []) as string[];
  }
  cambiarHora(clave: string, i: number, valor: string) {
    const horas = [...this.horas(clave)];
    horas[i] = valor;
    this.datos[clave] = horas;
  }
  anadirHora(clave: string) {
    if (this.horas(clave).length < 24) this.datos[clave] = [...this.horas(clave), '09:00'];
  }
  quitarHora(clave: string, i: number) {
    this.datos[clave] = this.horas(clave).filter((_, indice) => indice !== i);
  }
}
