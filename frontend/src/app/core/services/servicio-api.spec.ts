import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ServicioApi } from './servicio-api';
import { ServicioAplicacion } from './servicio-aplicacion';

describe('Conexión con Laravel', () => {
  let http: HttpTestingController;
  let api: ServicioApi;
  let app: ServicioAplicacion;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ServicioApi);
    app = TestBed.inject(ServicioAplicacion);
  });

  afterEach(() => http.verify());

  it('carga sesión y catálogos desde la API con cookies', async () => {
    const cargar = app.inicializar();
    const estado = http.expectOne({ method: 'GET', url: '/api/estado' });
    expect(estado.request.withCredentials).toBe(true);
    estado.flush({ base_de_datos_habilitada: true });
    await Promise.resolve();
    const usuario = { id: 8, nombre: 'Ane', correo: 'ane@example.test', espacio: 'personal' };
    http.expectOne('/api/yo').flush(usuario);
    await Promise.resolve();
    for (const ruta of ['mascotas', 'especies', 'razas', 'medicamentos']) {
      http.expectOne('/api/' + ruta).flush([]);
    }
    await cargar;
    expect(app.conectado()).toBe(true);
    expect(app.usuario()).toEqual(usuario);
  });

  it('no crea una sesión ni consulta datos si PostgreSQL no está disponible', async () => {
    const cargar = app.inicializar();
    http.expectOne('/api/estado').flush({ base_de_datos_habilitada: false });
    await cargar;
    http.expectNone('/api/yo');
    expect(app.estado()).toBe('pendiente');
    expect(app.usuario()).toBeNull();
    expect(app.mascotas()).toEqual([]);
  });

  it('informa del fallo de red sin cargar datos locales', async () => {
    const cargar = app.inicializar();
    http.expectOne('/api/estado').error(new ProgressEvent('error'));
    await cargar;
    expect(app.estado()).toBe('sin_conexion');
    expect(app.usuario()).toBeNull();
  });

  it('renueva la cookie CSRF al recibir un 419 y reintenta la escritura una vez', async () => {
    const datos = { nombre: 'Nori' };
    const guardar = api.enviar('POST', 'mascotas', datos);
    http.expectOne('/sanctum/csrf-cookie').flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    await Promise.resolve();
    const primera = http.expectOne({ method: 'POST', url: '/api/mascotas' });
    expect(primera.request.body).toEqual(datos);
    primera.flush({}, { status: 419, statusText: 'Page Expired' });
    await Promise.resolve();
    http.expectOne('/sanctum/csrf-cookie').flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne({ method: 'POST', url: '/api/mascotas' }).flush({ id: 10, ...datos });
    await expect(guardar).resolves.toEqual({ id: 10, ...datos });
  });
});
