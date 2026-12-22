import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ServicioTema {
  private readonly documento = inject(DOCUMENT);
  private readonly clave = 'petcare.tema';
  private readonly oscuroActual = signal(this.recuperar());
  readonly oscuro = this.oscuroActual.asReadonly();

  constructor() {
    effect(() => {
      const oscuro = this.oscuro();
      this.documento.documentElement.classList.toggle('tema-oscuro', oscuro);
      try {
        this.documento.defaultView?.localStorage.setItem(this.clave, oscuro ? 'oscuro' : 'claro');
      } catch {
        /* La preferencia sigue disponible para esta sesión. */
      }
    });
  }

  alternar() {
    this.oscuroActual.update((valor) => !valor);
  }

  private recuperar() {
    try {
      return this.documento.defaultView?.localStorage.getItem(this.clave) === 'oscuro';
    } catch {
      return false;
    }
  }
}
