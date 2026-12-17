import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  Campo,
  FormularioCamposComponent,
} from '../../shared/components/formulario-campos.component';
import { EstadoPaginaComponent } from '../../shared/components/estado-pagina.component';
import { PaginaApi } from '../../shared/components/pagina-api';
import { DatosFormulario, Usuario } from '../../shared/models/api';
import { TraducirPipe } from '../../shared/pipes/traducir.pipe';

@Component({
  imports: [FormularioCamposComponent, EstadoPaginaComponent, TraducirPipe],
  template: `
    <div class="titulo-pagina">
      <div>
        <p class="sobrelinea">PETCARE</p>
        <h1>{{ 'Tu cuenta, tus cuidados' | traducir }}</h1>
        <p>{{ 'Accede a tu cuenta personal o al refugio del que formas parte.' | traducir }}</p>
      </div>
    </div>
    <app-estado [error]="error()" [aviso]="aviso()" [ocupado]="ocupado()" />
    <div class="acceso-distribucion">
      <section class="panel formulario">
        <div class="pestanas" role="group" [attr.aria-label]="'Acceso a la cuenta' | traducir">
          <button
            class="boton"
            [disabled]="ocupado()"
            [attr.aria-pressed]="modo() === 'inicio'"
            [class.primario]="modo() === 'inicio'"
            (click)="cambiar('inicio')"
          >
            {{ 'Iniciar sesión' | traducir }}
          </button>
          <button
            class="boton"
            [disabled]="ocupado()"
            [attr.aria-pressed]="modo() === 'registro'"
            [class.primario]="modo() === 'registro'"
            (click)="cambiar('registro')"
          >
            {{ 'Crear cuenta' | traducir }}
          </button>
        </div>
        <app-formulario
          [campos]="campos"
          [valores]="valores"
          [ocupado]="ocupado()"
          [mostrarCancelar]="false"
          [etiquetaGuardar]="modo() === 'inicio' ? 'Entrar' : 'Crear cuenta'"
          (guardar)="guardar($event)"
        />
        @if (modo() === 'registro') {
          <p class="ayuda">
            {{
              'No hay recuperación de contraseña. Guarda tus credenciales en un lugar seguro.'
                | traducir
            }}
          </p>
        }
      </section>
      @if (app.demo) {
        <aside class="panel acceso-prueba">
          <span class="insignia">{{ 'Demostración local' | traducir }}</span>
          <h2>{{ 'Empieza a explorar' | traducir }}</h2>
          <dl class="credenciales-prueba">
            <div>
              <dt>{{ 'Personal' | traducir }}</dt>
              <dd>prueba / cuidador</dd>
            </div>
            <div>
              <dt>{{ 'Refugio' | traducir }}</dt>
              <dd>refugio / cuidador-refugio</dd>
            </div>
            <div>
              <dt>{{ 'Contraseña' | traducir }}</dt>
              <dd>Birtlh123.</dd>
            </div>
          </dl>
          <div class="pestanas">
            <button class="boton" [disabled]="ocupado()" (click)="rellenarPrueba()">
              {{ 'Probar Personal' | traducir }}</button
            ><button class="boton" [disabled]="ocupado()" (click)="rellenarPrueba('refugio')">
              {{ 'Probar Refugio' | traducir }}
            </button>
          </div>
          <p class="ayuda">
            {{
              'Las cuentas, los códigos y los cambios de esta demostración solo existen en este navegador.'
                | traducir
            }}
          </p>
        </aside>
      }
    </div>
  `,
})
export class AccesoComponent extends PaginaApi {
  private readonly ruta = inject(ActivatedRoute);
  readonly modo = signal<'inicio' | 'registro'>('inicio');
  valores: DatosFormulario = {};
  campos: Campo[] = [];
  constructor() {
    super();
    this.cambiar('inicio');
  }
  cambiar(modo: 'inicio' | 'registro') {
    this.modo.set(modo);
    this.error.set('');
    this.aviso.set('');
    this.valores = {};
    const camposEspacio: Campo[] = [
      {
        clave: 'espacio',
        etiqueta: 'Tipo de cuenta',
        tipo: 'select',
        requerido: true,
        opciones: [
          { valor: 'personal', etiqueta: 'Personal' },
          { valor: 'refugio', etiqueta: 'Refugio' },
        ],
        limpiarAlCambiar: ['modo_refugio', 'nombre_refugio', 'codigo_refugio'],
      },
      {
        clave: 'modo_refugio',
        etiqueta: 'Cómo acceder al refugio',
        tipo: 'select',
        requerido: true,
        opciones: [
          { valor: 'crear', etiqueta: 'Crear un refugio' },
          { valor: 'unirse', etiqueta: 'Unirme a un refugio' },
        ],
        visible: (d) => d['espacio'] === 'refugio',
        limpiarAlCambiar: ['nombre_refugio', 'codigo_refugio'],
      },
      {
        clave: 'nombre_refugio',
        etiqueta: 'Nombre del refugio',
        requerido: true,
        max: 100,
        visible: (d) => d['espacio'] === 'refugio' && d['modo_refugio'] === 'crear',
      },
      {
        clave: 'codigo_refugio',
        etiqueta: 'Código de invitación',
        requerido: true,
        max: 30,
        visible: (d) => d['espacio'] === 'refugio' && d['modo_refugio'] === 'unirse',
        ayuda: 'Usa el mismo correo para el que se creó la invitación.',
      },
    ];
    this.campos = [
      ...(modo === 'registro'
        ? [
            {
              clave: 'nombre',
              etiqueta: 'Nombre',
              requerido: true,
              max: 100,
              autocomplete: 'name',
            } as Campo,
          ]
        : []),
      {
        clave: 'correo',
        etiqueta: this.app.demo && modo === 'inicio' ? 'Correo o usuario' : 'Correo electrónico',
        tipo: this.app.demo && modo === 'inicio' ? 'text' : 'email',
        requerido: true,
        max: 254,
        autocomplete: 'username',
      },
      {
        clave: 'contrasena',
        etiqueta: 'Contraseña',
        tipo: 'password',
        requerido: true,
        autocomplete: modo === 'inicio' ? 'current-password' : 'new-password',
        ayuda: modo === 'registro' ? 'Al menos 10 caracteres, con letras y números.' : undefined,
      },
      ...(modo === 'registro'
        ? [
            {
              clave: 'contrasena_confirmation',
              etiqueta: 'Repetir contraseña',
              tipo: 'password',
              requerido: true,
              autocomplete: 'new-password',
            } as Campo,
          ]
        : []),
      ...(modo === 'registro' && this.app.demo ? camposEspacio : []),
      ...(this.app.demo && modo === 'inicio'
        ? [
            {
              clave: 'recordar',
              etiqueta: 'Mantener la sesión en este navegador',
              tipo: 'checkbox',
              ayuda: 'Actívalo solo en un dispositivo personal.',
            } as Campo,
          ]
        : []),
    ];
  }
  rellenarPrueba(correo = 'prueba') {
    this.cambiar('inicio');
    this.valores = { correo, contrasena: 'Birtlh123.', recordar: false };
  }
  guardar(datos: DatosFormulario) {
    void this.ejecutar(async () => {
      const usuario =
        this.modo() === 'inicio'
          ? await this.api.enviar<Usuario>('POST', 'inicio-sesion', datos)
          : (await this.api.enviar<{ usuario: Usuario }>('POST', 'registro', datos)).usuario;
      await this.app.sesion(usuario);
      const volver = this.ruta.snapshot.queryParamMap.get('volver');
      const volverA = volver?.split(/[?#]/)[0];
      const destino =
        this.modo() === 'inicio' &&
        volver &&
        volver.startsWith('/') &&
        !volver.startsWith('//') &&
        !volver.includes('\\') &&
        volverA !== '/' &&
        volverA !== '/inicio' &&
        !/^\/acceso(?:[/?#]|$)/.test(volver)
          ? volver
          : usuario.espacio === 'refugio'
            ? '/refugio'
            : '/inicio';
      await this.router.navigateByUrl(destino);
    });
  }
}
