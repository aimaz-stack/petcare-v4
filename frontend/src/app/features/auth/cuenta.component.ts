import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DatosFormulario, formularioDe, Usuario } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';

@Component({
  imports: [RouterLink, FormularioCamposComponent, EstadoPaginaComponent, TraducirPipe],
  template: `
    <div class="titulo-pagina">
      <div>
        <h1>{{ 'Mi cuenta' | traducir }}</h1>
        <p>{{ 'Gestiona tu perfil y el acceso a tu cuenta.' | traducir }}</p>
      </div>
      <span class="insignia">{{
        (app.espacio() === 'refugio' ? 'Refugio' : 'Personal') | traducir
      }}</span>
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    <div class="pestanas">
      @for (opcion of opciones; track opcion.clave) {
        <button
          class="boton"
          [disabled]="ocupado()"
          [attr.aria-pressed]="seccion() === opcion.clave"
          [class.primario]="seccion() === opcion.clave"
          (click)="seleccionar(opcion.clave)"
        >
          {{ opcion.titulo | traducir }}
        </button>
      }
    </div>
    <section class="panel formulario">
      <h2>{{ titulo | traducir }}</h2>
      @if (seccion() === 'eliminar') {
        @if (app.espacio() === 'refugio') {
          <p class="error">
            {{
              'Si gestionas un refugio, primero registra la salida de todos sus animales. Al eliminar la cuenta se borrarán el refugio, su archivo y el acceso de sus cuidadores.'
                | traducir
            }}
          </p>
        } @else {
          <p class="error">
            {{ 'Primero elimina tus mascotas de tu cuenta.' | traducir }}
            {{ 'Las mascotas de tu papelera se borrarán definitivamente.' | traducir }}
          </p>
        }
      }
      <app-formulario
        [campos]="campos"
        [valores]="valores"
        [ocupado]="ocupado()"
        [peligro]="seccion() === 'eliminar'"
        [etiquetaGuardar]="seccion() === 'eliminar' ? 'Confirmar eliminación' : 'Guardar'"
        (guardar)="guardar($event)"
        (cancelar)="seleccionar('perfil')"
      />
    </section>
    <section class="panel bloque">
      <h2>{{ 'Más opciones' | traducir }}</h2>
      <div class="pestanas">
        @if (app.espacio() === 'personal') {
          <a class="boton" routerLink="/mascotas/estadisticas">{{
            'Dashboard de mascotas' | traducir
          }}</a>
        }
        <a class="boton" routerLink="/ayuda">{{ 'Ayuda' | traducir }}</a>
      </div>
    </section>
    <section class="panel bloque">
      <h2>{{ 'Sesión actual' | traducir }}</h2>
      <p>{{ app.usuario()?.correo }}</p>
      <button class="boton" [disabled]="ocupado()" (click)="exportar()">
        {{ 'Exportar mis datos (JSON)' | traducir }}
      </button>
      <button class="boton" [disabled]="ocupado()" (click)="cerrarSesion()">
        {{ 'Cerrar sesión' | traducir }}
      </button>
    </section>
  `,
})
export class CuentaComponent extends PaginaApi implements OnInit {
  readonly seccion = signal('perfil');
  valores: DatosFormulario = {};
  campos: Campo[] = [];
  titulo = '';
  readonly opciones = [
    { clave: 'perfil', titulo: 'Perfil' },
    { clave: 'contrasena', titulo: 'Cambiar contraseña' },
    { clave: 'eliminar', titulo: 'Eliminar cuenta' },
  ];
  ngOnInit() {
    this.seleccionar('perfil');
  }
  seleccionar(seccion: string) {
    this.seccion.set(seccion);
    this.error.set('');
    this.titulo = this.opciones.find((o) => o.clave === seccion)!.titulo;
    this.valores =
      seccion === 'perfil' && this.app.usuario() ? formularioDe(this.app.usuario()!) : {};
    const actual: Campo = {
      clave: 'contrasena_actual',
      etiqueta: 'Contraseña actual',
      tipo: 'password',
      requerido: true,
    };
    this.campos =
      seccion === 'perfil'
        ? [
            {
              clave: 'nombre',
              etiqueta: 'Nombre',
              requerido: true,
              max: 100,
              autocomplete: 'name',
            },
            {
              clave: 'correo',
              etiqueta: 'Correo electrónico',
              tipo: 'email',
              requerido: true,
              max: 254,
              autocomplete: 'username',
            },
            ...(this.app.espacio() === 'personal'
              ? [
                  {
                    clave: 'telefono_emergencia',
                    etiqueta: 'Teléfono de emergencia (opcional)',
                    max: 25,
                    autocomplete: 'tel',
                    ayuda:
                      'Al indicarlo, se comparte en la ficha clínica con los miembros de tus mascotas.',
                  },
                ]
              : []),
            actual,
          ]
        : seccion === 'contrasena'
          ? [
              actual,
              {
                clave: 'contrasena',
                etiqueta: 'Nueva contraseña',
                tipo: 'password',
                requerido: true,
                ayuda: 'Al menos 10 caracteres, con letras y números.',
              },
              {
                clave: 'contrasena_confirmation',
                etiqueta: 'Repetir contraseña',
                tipo: 'password',
                requerido: true,
              },
            ]
          : [actual];
  }
  cerrarSesion() {
    void this.ejecutar(() => this.app.salir());
  }
  exportar() {
    void this.ejecutar(async () => {
      const contenido = JSON.stringify(await this.api.get<unknown>('yo/exportacion'), null, 2);
      const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'petcare-datos-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'Copia de datos descargada.');
  }
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      if (this.seccion() === 'perfil')
        this.app.usuario.set(await this.api.enviar<Usuario>('PATCH', 'yo', datos));
      if (this.seccion() === 'contrasena') await this.api.enviar('POST', 'contrasena', datos);
      if (this.seccion() === 'eliminar') {
        await this.api.enviar('DELETE', 'yo', datos);
        this.app.limpiar();
        this.api.reiniciarCsrf();
        await this.router.navigate(['/acceso']);
      }
      this.valores = this.seccion() === 'perfil' ? formularioDe(this.app.usuario()!) : {};
    }, 'Cambios guardados.');
  }
}
