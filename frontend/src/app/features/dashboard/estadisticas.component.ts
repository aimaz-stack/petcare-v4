import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ServicioIdioma } from '../../core/services/servicio-idioma';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { GraficoComponent } from '../../shared/components/grafico.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { fechaLocal } from '../../shared/models/api';
import {
  DatosEstadisticas,
  etiquetaDia,
  intervalos,
  sumarDias,
} from '../../shared/models/estadisticas';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';

const completados = ['realizada', 'completada', 'administrada'];
const pendientes = ['pendiente', 'programada', 'atrasada', 'pendiente_confirmacion'];

@Component({
  selector: 'app-estadisticas',
  imports: [FormsModule, RouterLink, EstadoPaginaComponent, GraficoComponent, TraducirPipe],
  template: `
    @if (resumen()) {
      <div class="titulo-seccion">
        <h2>{{ 'Dashboard de mascotas' | traducir }} · {{ 'Últimos 30 días' | traducir }}</h2>
        <a routerLink="/mascotas/estadisticas">{{ 'Ver gráficos y filtros' | traducir }}</a>
      </div>
    } @else {
      <a class="volver" routerLink="/inicio">{{ '← Inicio' | traducir }}</a>
      <div class="titulo-pagina">
        <div>
          <h1>{{ 'Dashboard de mascotas' | traducir }}</h1>
          <p>{{ 'Actividad sanitaria y cuidados de tus mascotas.' | traducir }}</p>
        </div>
      </div>
      <div class="panel filtros filtros-superiores">
        <label
          >{{ 'Periodo' | traducir
          }}<select
            [ngModel]="periodo()"
            [disabled]="ocupado()"
            (ngModelChange)="cambiarPeriodo(+$event)"
          >
            <option value="7">{{ 'Últimos 7 días' | traducir }}</option>
            <option value="30">{{ 'Últimos 30 días' | traducir }}</option>
            <option value="90">{{ 'Últimos 90 días' | traducir }}</option>
          </select></label
        >
        <label
          >{{ 'Mascota' | traducir
          }}<select [ngModel]="mascotaId()" (ngModelChange)="mascotaId.set(+$event)">
            <option value="0">{{ 'Todas las mascotas' | traducir }}</option>
            @for (m of app.mascotas(); track m.id) {
              <option [value]="m.id">{{ m.nombre }}</option>
            }
          </select></label
        >
        <label
          >{{ 'Tipo de cuidado' | traducir
          }}<select [ngModel]="tipo()" (ngModelChange)="tipo.set($event)">
            <option value="">{{ 'Todos' | traducir }}</option>
            @for (opcion of tipos; track opcion.clave) {
              <option [value]="opcion.clave">{{ opcion.etiqueta | traducir }}</option>
            }
          </select></label
        >
      </div>
    }
    <app-estado [ocupado]="ocupado()" [error]="error()" />
    @if (error()) {
      <button type="button" class="boton" (click)="cargar()">
        {{ 'Reintentar carga' | traducir }}
      </button>
    }
    @if (datos()) {
      @if (datos()?.limitado) {
        <p>{{ 'Hay demasiados eventos. Reduce el intervalo o filtra por mascota.' | traducir }}</p>
      }
      <div class="rejilla-graficos">
        <app-grafico
          tipo="donut"
          titulo="Cuidados completados y pendientes"
          nota="No incluye cancelaciones ni dosis omitidas."
          [filas]="donut()"
          [series]="['Cuidados']"
        />
        @if (!resumen()) {
          <app-grafico
            tipo="barras"
            titulo="Actividad por mascota"
            [filas]="barras()"
            [series]="['Cuidados programados', 'Consultas registradas']"
          />
          <app-grafico
            tipo="linea"
            titulo="Registros sanitarios en el tiempo"
            [filas]="linea()"
            [series]="['Consultas registradas', 'Dosis registradas']"
          />
        }
      </div>
    }
  `,
})
export class EstadisticasComponent extends PaginaApi implements OnInit {
  private readonly idioma = inject(ServicioIdioma);
  readonly resumen = input(false);
  readonly periodo = signal(30);
  readonly mascotaId = signal(0);
  readonly tipo = signal('');
  readonly datos = signal<DatosEstadisticas | null>(null);
  readonly hoy = fechaLocal();
  readonly desde = computed(() => sumarDias(this.hoy, 1 - this.periodo()));
  readonly tipos = [
    { clave: 'consulta', etiqueta: 'Consulta' },
    { clave: 'cita', etiqueta: 'Cita' },
    { clave: 'tarea', etiqueta: 'Tarea' },
    { clave: 'dosis', etiqueta: 'Dosis' },
    { clave: 'vacuna', etiqueta: 'Vacuna' },
    { clave: 'desparasitacion', etiqueta: 'Desparasitación' },
    { clave: 'reposicion_stock', etiqueta: 'Reposición de stock' },
  ];
  readonly cuidados = computed(() => (this.datos()?.cuidados ?? []).filter((e) => this.incluye(e)));
  readonly registros = computed(() =>
    (this.datos()?.registros ?? []).filter((e) => this.incluye(e)),
  );
  readonly donut = computed(() => [
    {
      etiqueta: this.idioma.traducir('Completados'),
      valores: [this.cuidados().filter((e) => completados.includes(e.estado)).length],
    },
    {
      etiqueta: this.idioma.traducir('Pendientes'),
      valores: [this.cuidados().filter((e) => pendientes.includes(e.estado)).length],
    },
  ]);
  readonly barras = computed(() =>
    this.app
      .mascotas()
      .filter((m) => !this.mascotaId() || this.mascotaId() === m.id)
      .map((m) => ({
        etiqueta: m.nombre,
        valores: [
          this.cuidados().filter(
            (e) => e.mascota_id === m.id && [...completados, ...pendientes].includes(e.estado),
          ).length,
          this.registros().filter((e) => e.mascota_id === m.id && e.tipo === 'consulta').length,
        ],
      })),
  );
  readonly linea = computed(() => {
    const registros = this.registros();
    return registros.length
      ? intervalos(this.desde(), this.periodo()).map(({ inicio, fin }) => ({
          etiqueta: etiquetaDia(fin),
          valores: ['consulta', 'dosis'].map(
            (tipo) =>
              registros.filter((r) => r.tipo === tipo && r.fecha >= inicio && r.fecha <= fin)
                .length,
          ),
        }))
      : [];
  });

  ngOnInit() {
    this.cargar();
  }
  cambiarPeriodo(dias: number) {
    this.periodo.set(dias);
    this.cargar();
  }
  cargar() {
    this.datos.set(null);
    void this.ejecutar(async () =>
      this.datos.set(
        await this.api.get<DatosEstadisticas>(
          `estadisticas?desde=${this.desde()}&hasta=${this.hoy}&zona_horaria=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`,
        ),
      ),
    );
  }
  private incluye(e: { mascota_id: number; tipo: string }) {
    return (
      (!this.mascotaId() || e.mascota_id === this.mascotaId()) &&
      (!this.tipo() || e.tipo === this.tipo())
    );
  }
}
