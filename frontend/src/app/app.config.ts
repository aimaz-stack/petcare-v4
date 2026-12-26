import { ApplicationConfig, provideBrowserGlobalErrorListeners, LOCALE_ID } from '@angular/core';
import { provideHttpClient, withXsrfConfiguration } from '@angular/common/http';
import { registerLocaleData } from '@angular/common';
import es from '@angular/common/locales/es';
import { provideRouter, withInMemoryScrolling, withViewTransitions } from '@angular/router';

import { routes } from './app.routes';

registerLocaleData(es);
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition, from, to }) => {
          const recorrido = (ruta: typeof from) => {
            const segmentos: string[] = [];
            for (let actual: typeof ruta | null = ruta; actual; actual = actual.firstChild) {
              segmentos.push(...actual.url.map((segmento) => segmento.path));
            }
            return segmentos.join('/');
          };
          if (
            globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
            recorrido(from) === recorrido(to)
          ) {
            transition.skipTransition();
          }
        },
      }),
    ),
    provideHttpClient(
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
    ),
    { provide: LOCALE_ID, useValue: 'es' },
  ],
};
