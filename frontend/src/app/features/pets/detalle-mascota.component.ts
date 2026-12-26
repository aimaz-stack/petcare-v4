import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { JsonPipe } from '@angular/common';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { NavegacionMascotaComponent } from '../../shared/components/navegacion-mascota.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { Auditoria, DatosFormulario, formularioDe, MascotaApi } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';
import { FechaLocalizadaPipe } from '../../shared/pipes/fecha-localizada.pipe';
import { normalizarMascota } from './campos-mascota';
import { FichaFormularioComponent } from './ficha-formulario.component';
@Component({
  imports: [
    RouterLink,
    JsonPipe,
    FichaFormularioComponent,
    FormularioCamposComponent,
    EstadoPaginaComponent,
    NavegacionMascotaComponent,
    TraducirPipe,
    FechaLocalizadaPipe,
  ],
  template: `
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    @if (mascota(); as m) {
      <app-navegacion-mascota
        [mascotaId]="m.id"
        activa="ficha"
        [ocupado]="ocupado()"
        (cambio)="router.navigate(['/mascotas', $event])"
      />
      @if (confirmarBorrado()) {
        <section class="panel confirmacion" style="margin-bottom: 20px">
          <h2>
            {{
              (m.numero_propietarios > 1
                ? '¿Eliminar de tu cuenta?'
                : '¿Mover la mascota a la papelera?'
              ) | traducir
            }}
          </h2>
          <p>
            {{
              (m.numero_propietarios > 1
                ? 'Perderás tu acceso. Los demás propietarios y ayudantes conservarán la mascota y su historial.'
                : 'Solo tú podrás restaurar la mascota y su historial desde la papelera durante 30 días.'
              ) | traducir
            }}
          </p>
          <app-formulario
            [campos]="camposBorrado"
            [valores]="valoresBorrado"
            [ocupado]="ocupado()"
            etiquetaGuardar="Confirmar eliminación"
            (guardar)="eliminar($event)"
            (cancelar)="confirmarBorrado.set(false); valoresBorrado = {}"
          />
        </section>
      }
      @if (confirmarAbandono()) {
        <section class="panel confirmacion" style="margin-bottom: 20px">
          <h2>{{ '¿Dejar de colaborar con esta mascota?' | traducir }}</h2>
          <p>
            {{
              'Perderás el acceso a esta mascota, pero podrás recuperar tu colaboración desde la papelera durante 30 días.'
                | traducir
            }}
          </p>
          <button class="boton peligro" [disabled]="ocupado()" (click)="abandonar()">
            {{ 'Confirmar salida' | traducir }}
          </button>
          <button class="boton" [disabled]="ocupado()" (click)="confirmarAbandono.set(false)">
            {{ 'Cancelar' | traducir }}
          </button>
        </section>
      }
      @if (editando()) {
        <section class="panel">
          <app-ficha-formulario
            [valores]="valores"
            [ocupado]="ocupado()"
            (guardar)="guardar($event)"
            (cancelar)="editando.set(false)"
          />
        </section>
      } @else {
        <div class="rejilla-panel" style="grid-template-columns: 1fr">
          <section class="panel">
            <div class="retrato detalle">
              @if (m.foto_url) {
                <img [src]="m.foto_url" [alt]="m.nombre" />
              } @else {
                <span aria-hidden="true">🐾</span>
              }
              @if (m.permiso === 'propietario') {
                <button
                  type="button"
                  class="boton pequeno"
                  style="
                    position: absolute;
                    bottom: 10px;
                    right: 10px;
                    z-index: 2;
                    padding: 7px 9px;
                    min-height: 34px;
                    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14);
                  "
                  [attr.aria-label]="'Editar' | traducir"
                  [attr.aria-expanded]="menuEdicion()"
                  (click)="menuEdicion.set(!menuEdicion())"
                >
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
              }
            </div>
            @if (m.permiso === 'propietario') {
              @if (menuEdicion()) {
                <div class="pestanas" style="margin-bottom: 14px; justify-content: flex-end">
                  <label class="boton cargar-foto"
                    >{{ 'Cambiar fotografía' | traducir
                    }}<input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      [disabled]="ocupado()"
                      (change)="foto($event)"
                  /></label>
                  @if (m.foto_url) {
                    <button class="boton" (click)="quitarFoto()" [disabled]="ocupado()">
                      {{ 'Quitar fotografía' | traducir }}
                    </button>
                  }
                  <button class="boton" (click)="menuEdicion.set(false); editar()">
                    {{ 'Editar ficha' | traducir }}
                  </button>
                  <button
                    class="boton peligro"
                    (click)="menuEdicion.set(false); confirmarBorrado.set(true)"
                  >
                    {{
                      (m.numero_propietarios > 1 ? 'Eliminar de mi cuenta' : 'Eliminar mascota')
                        | traducir
                    }}
                  </button>
                </div>
              }
            } @else if (m.permiso === 'ayudante') {
              <div style="display: flex; justify-content: flex-end; margin-bottom: 14px">
                <button class="boton peligro" (click)="confirmarAbandono.set(true)">
                  {{ 'Dejar de colaborar' | traducir }}
                </button>
              </div>
            }
            <dl class="ficha">
              @for (c of ficha; track c.clave) {
                <div>
                  <dt>{{ c.etiqueta | traducir }}</dt>
                  <dd>{{ valor(c.clave) | traducir }}</dd>
                </div>
              }
            </dl>
          </section>
          <section class="panel">
            <h2>{{ 'Sus cuidados' | traducir }}</h2>
            <h3>{{ 'Observaciones' | traducir }}</h3>
            <p class="texto-libre">{{ m.observaciones || ('Sin especificar' | traducir) }}</p>
          </section>
        </div>
      }
      @if (m.permiso === 'propietario') {
        <section class="panel bloque">
          <h2>{{ 'Auditoría de cambios' | traducir }}</h2>
          <button class="boton" (click)="verAuditoria(1)">
            {{ 'Consultar auditoría' | traducir }}
          </button>
          @for (a of auditoria(); track a.id) {
            <details class="registro-auditoria">
              <summary>
                {{ a.ocurrido_en | fechaLocalizada: 'medium' }} · {{ a.accion | traducir }} ·
                {{ a.autor }}
              </summary>
              <p>{{ a.entidad_tipo }} #{{ a.entidad_id }} · {{ a.motivo }}</p>
              <strong>{{ 'Antes' | traducir }}</strong>
              <pre>{{ a.valores_anteriores | json }}</pre>
              <strong>{{ 'Después' | traducir }}</strong>
              <pre>{{ a.valores_nuevos | json }}</pre>
            </details>
          }
          @if (paginas > 1) {
            <div class="pestanas">
              <button class="boton" [disabled]="pagina === 1" (click)="verAuditoria(pagina - 1)">
                {{ 'Anterior' | traducir }}</button
              ><span>{{ pagina }} / {{ paginas }}</span
              ><button
                class="boton"
                [disabled]="pagina === paginas"
                (click)="verAuditoria(pagina + 1)"
              >
                {{ 'Siguiente' | traducir }}
              </button>
            </div>
          }
        </section>
      }
    } @else if (!ocupado()) {
      <section class="panel vacio">
        <h1>{{ 'Mascota no encontrada' | traducir }}</h1>
        <a routerLink="/mascotas">{{ 'Volver a mis mascotas' | traducir }}</a>
      </section>
    }
  `,
})
export class DetalleMascotaComponent extends PaginaApi implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly destruccion = inject(DestroyRef);
  readonly mascota = signal<MascotaApi | null>(null);
  readonly editando = signal(false);
  readonly menuEdicion = signal(false);
  readonly confirmarBorrado = signal(false);
  readonly confirmarAbandono = signal(false);
  readonly auditoria = signal<Auditoria[]>([]);
  valores: DatosFormulario = {};
  pagina = 1;
  paginas = 1;
  readonly ficha = [
    { clave: 'raza', etiqueta: 'Raza' },
    { clave: 'sexo', etiqueta: 'Sexo' },
    { clave: 'nacimiento', etiqueta: 'Nacimiento' },
    { clave: 'peso_actual_kg', etiqueta: 'Peso actual (kg)' },
    { clave: 'esterilizacion', etiqueta: 'Esterilización' },
    { clave: 'microchip', etiqueta: 'Microchip' },
    { clave: 'color_caracteristicas', etiqueta: 'Color y características' },
    { clave: 'condiciones_cronicas', etiqueta: 'Condiciones crónicas relevantes' },
    { clave: 'clinica_habitual', etiqueta: 'Clínica veterinaria habitual' },
    { clave: 'telefono_clinica', etiqueta: 'Teléfono de la clínica' },
  ];
  valoresBorrado: DatosFormulario = {};
  readonly camposBorrado: Campo[] = [
    {
      clave: 'contrasena_actual',
      etiqueta: 'Contraseña actual',
      tipo: 'password',
      requerido: true,
    },
  ];
  ngOnInit() {
    this.ruta.paramMap.pipe(takeUntilDestroyed(this.destruccion)).subscribe((params) => {
      const id = params.get('id');
      if (!id || !this.app.conectado()) return;
      this.editando.set(false);
      this.menuEdicion.set(false);
      this.confirmarBorrado.set(false);
      this.confirmarAbandono.set(false);
      this.auditoria.set([]);
      this.pagina = 1;
      this.paginas = 1;
      void this.ejecutar(async () => {
        const m = await this.api.get<MascotaApi>(`mascotas/${id}`);
        this.mascota.set(m);
        this.app.mascotaSeleccionada.set(m.id);
      });
    });
  }
  valor(clave: string) {
    const m = this.mascota()!;
    if (clave === 'nacimiento')
      return m.anio_nacimiento
        ? [m.dia_nacimiento, m.mes_nacimiento, m.anio_nacimiento]
            .filter((v) => v !== null)
            .join('/')
        : 'Desconocido';
    return String((m as unknown as Record<string, unknown>)[clave] ?? 'Sin especificar');
  }
  editar() {
    this.valores = formularioDe(this.mascota()!);
    this.editando.set(true);
  }
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      this.mascota.set(
        await this.api.enviar<MascotaApi>(
          'PATCH',
          `mascotas/${this.mascota()!.id}`,
          normalizarMascota(datos),
        ),
      );
      await this.app.recargarMascotas();
      this.editando.set(false);
      this.menuEdicion.set(false);
    }, 'Cambios guardados.');
  }
  foto(evento: Event) {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    void this.ejecutar(async () => {
      if (archivo.size > 5 * 1024 * 1024) {
        this.error.set('La fotografía no puede superar 5 MB.');
        return;
      }
      const datos = new FormData();
      datos.append('fotografia', archivo);
      const actualizada = await this.api.enviar<MascotaApi>(
        'POST',
        `mascotas/${this.mascota()!.id}/fotografia`,
        datos,
      );
      const fotoUrl = actualizada.foto_url
        ? `${actualizada.foto_url}${actualizada.foto_url.includes('?') ? '&' : '?'}v=${Date.now()}`
        : null;
      this.mascota.set({ ...actualizada, foto_url: fotoUrl });
      await this.app.recargarMascotas();
    });
  }
  quitarFoto() {
    void this.ejecutar(async () => {
      await this.api.enviar('DELETE', `mascotas/${this.mascota()!.id}/fotografia`);
      this.mascota.update((m) => ({ ...m!, foto_url: null }));
      await this.app.recargarMascotas();
    });
  }
  eliminar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      try {
        await this.api.enviar('DELETE', `mascotas/${this.mascota()!.id}`, datos);
        await this.app.recargarMascotas();
        await this.router.navigate(['/mascotas']);
      } finally {
        this.valoresBorrado = {};
      }
    });
  }
  abandonar() {
    void this.ejecutar(async () => {
      await this.api.enviar(
        'DELETE',
        `mascotas/${this.mascota()!.id}/colaboradores/${this.app.usuario()!.id}`,
      );
      await this.app.recargarMascotas();
      await this.router.navigate(['/mascotas']);
    });
  }
  verAuditoria(pagina: number) {
    void this.ejecutar(async () => {
      const a = await this.api.get<{ data: Auditoria[]; last_page: number }>(
        `mascotas/${this.mascota()!.id}/auditoria?page=${pagina}`,
      );
      this.auditoria.set(a.data);
      this.pagina = pagina;
      this.paginas = a.last_page;
    });
  }
}
