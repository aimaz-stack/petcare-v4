import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DocumentoSalida } from '../../shared/models/refugio';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';

const clasesHistorial: Partial<Record<string, string>> = {
  consultas: 'Consultas',
  alergias: 'Alergias',
  vacunas: 'Vacunas',
  desparasitaciones: 'Desparasitaciones',
  pesos: 'Peso',
  archivos: 'Archivos',
  otros: 'Otros',
};

@Component({
  imports: [EstadoPaginaComponent, RouterLink, FechaLocalizadaPipe, TraducirPipe],
  template: `
    <div class="pantalla-clinica">
      <a class="volver" routerLink="/refugio" [queryParams]="{ animal: id }">{{
        'Volver a la ficha' | traducir
      }}</a>
      <app-estado [error]="error()" [ocupado]="ocupado()" />
      @if (documento()) {
        <button type="button" class="boton primario" (click)="imprimir()">
          {{ 'Imprimir / Guardar PDF' | traducir }}
        </button>
      }
    </div>
    @if (documento(); as d) {
      <article class="panel bloque impresion-clinica documento-salida">
        <h1>{{ 'Documento de salida' | traducir }} · {{ d.mascota.nombre }}</h1>
        <p>
          {{ d.salida.fecha | fechaLocalizada: 'mediumDate' }} ·
          {{ (d.salida.adopcion ? 'Salida por adopción' : 'Salida') | traducir }}
        </p>
        <p>
          {{ 'Destino' | traducir }}: {{ d.salida.procedencia_destino }} ·
          {{ 'Motivo' | traducir }}: {{ d.salida.motivo }}
        </p>
        <h2>{{ 'Ficha del animal' | traducir }}</h2>
        @let m = d.mascota;
        <p>
          {{ m.otra_especie || m.especie.nombre | traducir }}
          @if (m.raza) {
            · {{ m.raza }}
          }
          · {{ m.sexo || 'Sin registrar' | traducir }}
        </p>
        <p>
          {{ 'Microchip' | traducir }}: {{ m.microchip || ('Sin registrar' | traducir) }} ·
          {{ 'Esterilización' | traducir }}: {{ m.esterilizacion | traducir }}
        </p>
        @if (m.anio_nacimiento) {
          <p>
            {{ 'Nacimiento' | traducir }}: {{ m.dia_nacimiento ? m.dia_nacimiento + '/' : ''
            }}{{ m.mes_nacimiento ? m.mes_nacimiento + '/' : '' }}{{ m.anio_nacimiento }}
          </p>
        }
        @if (m.peso_actual_kg) {
          <p>{{ 'Peso actual (kg)' | traducir }}: {{ m.peso_actual_kg }}</p>
        }
        @if (m.color_caracteristicas) {
          <p>{{ 'Color y características' | traducir }}: {{ m.color_caracteristicas }}</p>
        }
        @if (m.condiciones_cronicas) {
          <p>{{ 'Condiciones crónicas relevantes' | traducir }}: {{ m.condiciones_cronicas }}</p>
        }
        @if (m.clinica_habitual || m.telefono_clinica) {
          <p>
            {{ 'Clínica veterinaria habitual' | traducir }}: {{ m.clinica_habitual }}
            {{ m.telefono_clinica }}
          </p>
        }
        @if (m.observaciones) {
          <p>{{ 'Observaciones' | traducir }}: {{ m.observaciones }}</p>
        }
        <h2>{{ 'Historial veterinario' | traducir }}</h2>
        @for (r of d.historial; track r.id) {
          <p>
            <strong>{{ clases[r.clase] ?? r.clase | traducir }} · {{ r.titulo }}</strong>
            @if (r.fecha) {
              · {{ r.fecha | fechaLocalizada: 'mediumDate' }}
            }
            @if (r.clase === 'otros' && r['comentario'] !== r.titulo) {
              <br />{{ r['comentario'] }}
            }
            @if (r['observaciones']) {
              <br />{{ 'Observaciones' | traducir }}: {{ r['observaciones'] }}
            }
          </p>
        } @empty {
          <p>{{ 'Sin registrar' | traducir }}</p>
        }
        <h2>{{ 'Tratamientos' | traducir }}</h2>
        @for (t of d.tratamientos; track t.id) {
          <p>
            <strong>{{ t.nombre }}</strong> · {{ t.estado | traducir }} ·
            {{ t.version_actual.fecha_inicio | fechaLocalizada: 'mediumDate' }}
            @if (t.version_actual.cantidad) {
              · {{ t.version_actual.cantidad }} {{ t.version_actual.unidad }}
            }
            · {{ t.version_actual.tipo_frecuencia | traducir }}
            @if (t.version_actual.indicaciones) {
              <br />{{ t.version_actual.indicaciones }}
            }
          </p>
        } @empty {
          <p>{{ 'Sin registrar' | traducir }}</p>
        }
      </article>
    }
  `,
})
export class DocumentoSalidaComponent extends PaginaApi implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  readonly id = Number(this.ruta.snapshot.paramMap.get('id'));
  readonly clases = clasesHistorial;
  readonly documento = signal<DocumentoSalida | null>(null);
  ngOnInit() {
    const movimiento = Number(this.ruta.snapshot.paramMap.get('movimiento'));
    void this.ejecutar(async () => {
      this.documento.set(
        await this.api.get<DocumentoSalida>(`refugio/animales/${this.id}/salidas/${movimiento}`),
      );
    });
  }
  imprimir() {
    window.print();
  }
}
