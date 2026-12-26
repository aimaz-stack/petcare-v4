import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { ServicioApi } from '../../core/services/servicio-api';
import { RegistroSanitario } from '../../shared/models/api';
import { apiPrueba, mascotaPrueba } from '../../testing/datos-prueba';

function registro(
  id: number,
  clase: string,
  titulo: string,
  datos: Partial<RegistroSanitario> = {},
): RegistroSanitario {
  return {
    id,
    mascota_id: 2,
    clase,
    titulo,
    fecha: null,
    creado_por_id: 1,
    autor: 'Julen',
    puede_editar: false,
    ...datos,
  };
}

describe('Emergencia veterinaria', () => {
  let api: ReturnType<typeof apiPrueba>;

  beforeEach(() => {
    localStorage.removeItem('petcare.idioma');
    api = apiPrueba([
      mascotaPrueba(),
      mascotaPrueba({
        id: 2,
        nombre: 'Nube',
        permiso: 'ayudante',
        peso_actual_kg: '4.20',
        microchip: '123456789012345',
      }),
    ]);
    const get = api.get.getMockImplementation()!;
    api.get.mockImplementation(async (ruta) => {
      if (ruta === 'mascotas/2/historial')
        return [
          registro(1, 'alergias', 'Polen', { gravedad: 'leve' }),
          registro(2, 'alergias', 'Antibiótico A', { gravedad: 'grave', sintomas: 'Hinchazón' }),
          registro(3, 'consultas', 'Revisión anterior', { fecha: '2025-01-01' }),
          registro(4, 'consultas', 'Revisión renal', {
            fecha: '2026-03-15',
            diagnostico: 'Diagnóstico registrado',
          }),
          registro(4, 'vacunas', 'Vacuna trivalente', { fecha: '2026-02-01' }),
        ];
      if (ruta === 'mascotas/2/tratamientos')
        return [
          {
            id: 1,
            nombre: 'Tratamiento renal',
            estado: 'en_curso',
            version_actual: {
              fecha_inicio: '2026-03-15',
              fecha_fin: null,
              cantidad: '1',
              unidad: 'ml',
              indicaciones: 'Pauta registrada por la clínica.',
            },
          },
          { id: 2, nombre: 'Tratamiento anterior', estado: 'finalizado' },
        ];
      return get(ruta);
    });
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: ServicioApi, useValue: api }],
    });
  });
  afterEach(() => {
    localStorage.removeItem('petcare.idioma');
    document.documentElement.lang = 'es';
  });

  async function abrir(url: string) {
    const n = await RouterTestingHarness.create(url);
    await n.fixture.whenStable();
    n.detectChanges();
    return n;
  }

  it('ofrece acceso fuera del menú móvil y desde la ficha de una mascota compartida', async () => {
    const n = await abrir('/mascotas/2');
    const raiz = n.routeNativeElement!;
    expect(raiz.querySelector('.cabecera a.acceso-emergencia')?.getAttribute('href')).toBe(
      '/emergencia',
    );
    expect(raiz.querySelector('main a.acceso-emergencia')?.getAttribute('href')).toBe(
      '/mascotas/2/emergencia',
    );

    await n.navigateByUrl('/mascotas/2/emergencia');
    await n.fixture.whenStable();
    n.detectChanges();
    expect(raiz.querySelector('#identificacion-emergencia')?.textContent).toBe('Nube');
    expect(raiz.querySelector('app-navegacion-mascota .selector-titulo-mascota')).toBeNull();
    expect(raiz.querySelector('.impresion-clinica')?.textContent).toContain('Nube');
    const contenido = raiz.querySelector('main')!.textContent!;
    for (const texto of [
      '4.20 kg',
      '123456789012345',
      'Hinchazón',
      'Tratamiento renal',
      'Revisión renal',
      'Vacuna trivalente',
    ]) {
      expect(contenido).toContain(texto);
    }
    expect(contenido.indexOf('Antibiótico A')).toBeLessThan(contenido.indexOf('Polen'));
    expect(contenido).not.toContain('Tratamiento anterior');
    expect(contenido).not.toContain('Revisión anterior');
    expect(api.enviar).not.toHaveBeenCalled();
  });

  it('cambia de mascota sin conservar los datos de la anterior', async () => {
    const n = await abrir('/emergencia?mascota=2');
    const raiz = n.routeNativeElement!;
    raiz
      .querySelector<HTMLButtonElement>('app-navegacion-mascota .selector-titulo-mascota')!
      .click();
    n.detectChanges();
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('app-navegacion-mascota .opcion-mascota'))
      .find((b) => b.textContent?.trim() === 'Luna')!
      .click();
    await n.fixture.whenStable();
    n.detectChanges();
    const contenido = raiz.querySelector('main')!.textContent!;
    expect(raiz.querySelector('#identificacion-emergencia')?.textContent).toBe('Luna');
    expect(contenido).toContain('No hay alergias registradas');
    expect(contenido).not.toContain('Antibiótico A');
    expect(contenido).not.toContain('Tratamiento renal');
    expect(TestBed.inject(Router).url).toBe('/emergencia?mascota=1');

    await n.navigateByUrl('/emergencia?mascota=2');
    await n.fixture.whenStable();
    n.detectChanges();
    expect(raiz.querySelector('#identificacion-emergencia')?.textContent).toBe('Nube');
    expect(raiz.querySelector('main')?.textContent).toContain('Antibiótico A');
  });

  it('mantiene los datos disponibles si falla una sección y permite reintentar', async () => {
    const get = api.get.getMockImplementation()!;
    let fallo = true;
    api.get.mockImplementation(async (ruta) => {
      if (fallo && ruta === 'mascotas/2/historial') throw new HttpErrorResponse({ status: 503 });
      return get(ruta);
    });
    const n = await abrir('/emergencia?mascota=2');
    const main = n.routeNativeElement!.querySelector('main')!;
    expect(main.textContent).toContain('No se pudieron cargar las alergias');
    expect(main.textContent).not.toContain('No hay alergias registradas');
    expect(main.textContent).toContain('Tratamiento renal');
    fallo = false;
    [...main.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Reintentar carga'))!
      .click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.textContent).toContain('Antibiótico A');
    expect(main.textContent).not.toContain('Reintentar carga');
  });

  it('no consulta una mascota no autorizada ni la sustituye por otra', async () => {
    const n = await abrir('/emergencia?mascota=999');
    expect(n.routeNativeElement!.querySelector('main')?.textContent).toContain(
      'No puedes consultar la ficha solicitada',
    );
    expect(
      api.get.mock.calls.some(
        ([ruta]) => ruta.endsWith('/historial') || ruta.endsWith('/tratamientos'),
      ),
    ).toBe(false);
  });

  it('requiere sesión antes de acceder al resumen', async () => {
    const get = api.get.getMockImplementation()!;
    api.get.mockImplementation(async (ruta) => {
      if (ruta === 'yo') throw new HttpErrorResponse({ status: 401 });
      return get(ruta);
    });
    const n = await abrir('/emergencia?mascota=2');
    expect(TestBed.inject(Router).url).toMatch(/^\/acceso\?/);
    expect(n.routeNativeElement!.querySelector('.acceso-emergencia')).toBeNull();
    expect(api.get).not.toHaveBeenCalledWith('mascotas/2/historial');
  });

  it('traduce los rótulos al euskera sin cambiar los datos registrados', async () => {
    localStorage.setItem('petcare.idioma', 'eu');
    const n = await abrir('/emergencia?mascota=2');
    const main = n.routeNativeElement!.querySelector('main')!;
    expect(main.querySelector('h1')?.textContent).toBe('Albaitaritza-larrialdia');
    expect(main.textContent).toContain('Erregistratutako alergiak');
    expect(main.textContent).toContain('Antibiótico A');
    expect(main.textContent).toContain('Hinchazón');
  });
});
