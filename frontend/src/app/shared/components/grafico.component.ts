import { Component, computed, input } from '@angular/core';
import { TraducirPipe } from '../pipes/traducir.pipe';

export interface FilaGrafico {
  etiqueta: string;
  valores: number[];
}
const colores = ['#378366', '#ad6540', '#6c70b3', '#64819a', '#b16e90', '#68843c'];

@Component({
  selector: 'app-grafico',
  imports: [TraducirPipe],
  template: `
    <figure class="panel grafico">
      <figcaption>
        <h2>{{ titulo() | traducir }}</h2>
      </figcaption>
      @if (nota()) {
        <p>{{ nota() | traducir }}</p>
      }
      @if (filas().length && (tipo() === 'linea' || hayValores())) {
        @switch (tipo()) {
          @case ('donut') {
            <div class="donut-distribucion">
              <div class="donut" [style.background]="gradiente()" aria-hidden="true">
                <strong>{{ total() }}</strong>
              </div>
              <ul class="leyenda">
                @for (f of filas(); track $index; let i = $index) {
                  <li>
                    <span class="marca-grafico" [style.background]="color(i)"></span
                    ><span>{{ f.etiqueta }}</span
                    ><strong>{{ f.valores[0] }}</strong>
                  </li>
                }
              </ul>
            </div>
          }
          @case ('barras') {
            <ul class="barras-grafico" aria-hidden="true">
              @for (f of filas(); track $index; let fila = $index) {
                <li>
                  <span>{{ f.etiqueta }}</span>
                  @for (v of f.valores; track $index; let i = $index) {
                    <div class="canal-grafico">
                      <span
                        [style.width.%]="(v / maximo()) * 100"
                        [style.background]="color(i)"
                        [style.animation-delay.ms]="(fila % 8) * 35 + i * 40"
                      ></span
                      ><small>{{ v }}</small>
                    </div>
                  }
                </li>
              }
            </ul>
          }
          @case ('linea') {
            <div aria-hidden="true">
              <svg class="linea-grafico" viewBox="0 0 360 128">
                @for (nivel of [12, 64, 116]; track nivel) {
                  <line
                    x1="13"
                    x2="347"
                    [attr.y1]="nivel"
                    [attr.y2]="nivel"
                    stroke="currentColor"
                    opacity=".22"
                  />
                }
                <g class="trazado-grafico">
                  @for (nombre of series(); track nombre; let i = $index) {
                    <polyline
                      [attr.points]="puntos(i)"
                      fill="none"
                      [attr.stroke]="color(i)"
                      stroke-width="3"
                      vector-effect="non-scaling-stroke"
                    />
                    @for (f of filas(); track $index; let j = $index) {
                      <circle
                        [attr.cx]="x(j)"
                        [attr.cy]="y(f.valores[i])"
                        r="3"
                        [attr.fill]="color(i)"
                      />
                    }
                  }
                </g>
              </svg>
              <div class="extremos-grafico">
                <small>{{ filas()[0].etiqueta }}</small
                ><small>{{ filas().at(-1)?.etiqueta }}</small>
              </div>
            </div>
          }
        }
        @if (tipo() !== 'donut') {
          <ul class="leyenda leyenda-series">
            @for (nombre of series(); track nombre; let i = $index) {
              <li>
                <span class="marca-grafico" [style.background]="color(i)"></span
                >{{ nombre | traducir }}
              </li>
            }
          </ul>
        }
        <details>
          <summary>{{ 'Ver datos del gráfico' | traducir }}</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">{{ 'Categoría' | traducir }}</th>
                @for (s of series(); track s) {
                  <th scope="col">{{ s | traducir }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (f of filas(); track $index) {
                <tr>
                  <th scope="row">{{ f.etiqueta }}</th>
                  @for (v of f.valores; track $index) {
                    <td>{{ v }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </details>
      } @else {
        <p>{{ 'No hay datos para estos filtros.' | traducir }}</p>
      }
    </figure>
  `,
  styles: `
    .grafico {
      margin: 0;
      height: 100%;
    }
    .donut-distribucion {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 18px;
      margin-block: 16px;
    }
    .donut {
      width: 110px;
      aspect-ratio: 1;
      border-radius: 50%;
      display: grid;
      place-items: center;
    }
    .donut strong {
      border-radius: 50%;
      width: 67%;
      aspect-ratio: 1;
      display: grid;
      place-items: center;
      background: var(--fondo-panel, #fff);
      font-size: 24px;
    }
    .leyenda,
    .barras-grafico {
      list-style: none;
      padding: 0;
      margin: 0 0 12px;
    }
    .leyenda li {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-block: 5px;
      font-size: 13px;
    }
    .leyenda-series {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .marca-grafico {
      width: 11px;
      height: 11px;
      border-radius: 3px;
      flex: 0 0 auto;
    }
    .barras-grafico {
      max-height: 300px;
      overflow: auto;
    }
    .barras-grafico li {
      margin-bottom: 12px;
      font-size: 13px;
    }
    .canal-grafico {
      display: flex;
      gap: 5px;
      align-items: center;
      position: relative;
      margin-right: 22px;
    }
    .canal-grafico span {
      flex-shrink: 0;
      height: 8px;
      border-radius: 4px;
    }
    .linea-grafico {
      display: block;
      width: 100%;
      min-height: 105px;
    }
    .extremos-grafico {
      display: flex;
      justify-content: space-between;
    }
    details {
      margin-top: 12px;
    }
    table {
      width: 100%;
      font-size: 13px;
      border-collapse: collapse;
    }
    td,
    th {
      text-align: left;
      padding: 6px;
      border-bottom: 1px solid var(--borde);
      overflow-wrap: anywhere;
    }
    @media (prefers-reduced-motion: no-preference) {
      .grafico {
        animation: 0.26s var(--movimiento-suave, ease-out) both grafico-entra;
      }
      .donut {
        animation: 0.46s var(--movimiento-suave, ease-out) both donut-entra;
      }
      .canal-grafico span {
        transform-origin: left center;
        animation: 0.45s var(--movimiento-suave, ease-out) both barra-crece;
        transition:
          width 0.32s var(--movimiento-suave, ease-out),
          background-color 0.2s ease;
      }
      .trazado-grafico {
        animation: 0.56s var(--movimiento-suave, ease-out) both linea-aparece;
      }
    }
    @keyframes grafico-entra {
      from {
        opacity: 0;
        transform: translateY(5px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }
    @keyframes donut-entra {
      from {
        opacity: 0;
        transform: scale(0.85);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }
    @keyframes barra-crece {
      from {
        transform: scaleX(0);
      }
      to {
        transform: none;
      }
    }
    @keyframes linea-aparece {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
  `,
})
export class GraficoComponent {
  readonly titulo = input.required<string>();
  readonly tipo = input.required<'donut' | 'barras' | 'linea'>();
  readonly nota = input('');
  readonly filas = input.required<FilaGrafico[]>();
  readonly series = input.required<string[]>();
  readonly total = computed(() => this.filas().reduce((s, f) => s + (f.valores[0] ?? 0), 0));
  readonly hayValores = computed(() => this.filas().some((f) => f.valores.some((v) => v > 0)));
  readonly maximo = computed(() =>
    this.filas().reduce((max, fila) => fila.valores.reduce((m, v) => Math.max(m, v), max), 1),
  );
  readonly gradiente = computed(() => {
    let inicio = 0;
    const total = this.total();
    return `conic-gradient(${this.filas()
      .filter((f) => f.valores[0] > 0)
      .map((f) => {
        const color = this.color(this.filas().indexOf(f));
        const fin = inicio + (f.valores[0] / total) * 100;
        const tramo = `${color} ${inicio}% ${fin}%`;
        inicio = fin;
        return tramo;
      })
      .join(', ')})`;
  });
  color(i: number) {
    return colores[i % colores.length];
  }
  x(i: number) {
    return 13 + (i * 334) / Math.max(1, this.filas().length - 1);
  }
  y(valor: number) {
    return 116 - ((valor ?? 0) * 104) / this.maximo();
  }
  puntos(serie: number) {
    return this.filas()
      .map((f, i) => `${this.x(i)},${this.y(f.valores[serie])}`)
      .join(' ');
  }
}
