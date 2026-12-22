import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { ServicioApi } from '../../core/services/servicio-api';
import { AnimalRefugio, VistaRefugio } from '../../shared/models/refugio';
import { fechaLocal } from '../../shared/models/api';
import { apiPrueba, mascotaPrueba, usuarioPrueba } from '../../testing/datos-prueba';

describe('Pantallas personales y de refugio con respuestas de la API', () => {
  const crearAnimal = (id: number, nombre: string): AnimalRefugio => ({
    mascota: mascotaPrueba({ id, nombre, clinica_habitual: 'Clínica del refugio' }),
    estado: 'ingreso',
    movimientos: [{
      id, tipo: 'entrada', fecha: fechaLocal(), procedencia_destino: 'Centro', motivo: 'Ingreso', autor: 'Gestor',
    }],
  });
  let vista: VistaRefugio;
  let espacio: 'personal' | 'refugio';
  let api: ReturnType<typeof apiPrueba>;

  beforeEach(() => {
    localStorage.clear();
    espacio = 'personal';
    const mascotas = [mascotaPrueba({ nombre: 'Luna' }), mascotaPrueba({ id: 2, nombre: 'Ámbar' })];
    vista = {
      nombre: 'Refugio nuevo', gestor: true, permisos: ['movimientos', 'consultas', 'tratamientos', 'ficha'],
      animales: [crearAnimal(11, 'Brisa'), crearAnimal(12, 'Nala'), crearAnimal(13, 'Coco')],
    };
    api = apiPrueba(mascotas);
    const get = api.get.getMockImplementation()!;
    api.get.mockImplementation(async (ruta) => {
      if (ruta === 'yo') return { ...usuarioPrueba, espacio };
      if (ruta === 'refugio') return vista;
      if (ruta === 'refugio/cuidadores') return [{
        usuario_id: 8, nombre: 'Cuidador de prueba', correo: 'cuidador@example.test', todos: false,
        animal_ids: [11, 12], permisos: ['consultas', 'dosis'],
      }];
      if (ruta.startsWith('estadisticas?')) {
        return { cuidados: [], registros: [{ mascota_id: 1, fecha: fechaLocal(), tipo: 'consulta' }] };
      }
      const animal = vista.animales.find((a) => ruta === `refugio/animales/${a.mascota.id}`);
      if (animal) return animal;
      if (ruta === 'refugio/animales/11/salidas/20') {
        return { mascota: vista.animales[0].mascota, salida: vista.animales[0].movimientos.at(-1), historial: [], tratamientos: [] };
      }
      return get(ruta);
    });
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: ServicioApi, useValue: api }],
    });
  });
  afterEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'es';
    document.documentElement.classList.remove('tema-oscuro');
  });

  async function abrir(url: string, tipo: 'personal' | 'gestor' | 'cuidador' = 'personal') {
    espacio = tipo === 'personal' ? 'personal' : 'refugio';
    if (tipo === 'cuidador') {
      vista = { ...vista, gestor: false, permisos: ['consultas'], animales: vista.animales.slice(0, 2) };
    }
    const n = await RouterTestingHarness.create(url);
    await n.fixture.whenStable();
    n.detectChanges();
    return n;
  }

  it('muestra los tres gráficos personales, permite filtrar y guarda el tema', async () => {
    const n = await abrir('/mascotas/estadisticas');
    const main = n.routeNativeElement!.querySelector('main')!;
    expect(main.querySelectorAll('app-grafico')).toHaveLength(3);
    expect(main.querySelector('app-grafico svg polyline')).not.toBeNull();
    const [periodo, mascota] = main.querySelectorAll<HTMLSelectElement>(
      '.filtros-superiores select',
    );
    expect(periodo.value).toBe('30');
    mascota.value = '2';
    mascota.dispatchEvent(new Event('change'));
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.querySelector('app-grafico:nth-child(2)')?.textContent).not.toContain('Luna');
    n.routeNativeElement!.querySelector<HTMLButtonElement>('#tema')!.click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(document.documentElement.classList.contains('tema-oscuro')).toBe(true);
    expect(localStorage.getItem('petcare.tema')).toBe('oscuro');
  });

  it('muestra al gestor los gráficos de refugio y la edición del equipo', async () => {
    const n = await abrir('/refugio', 'gestor');
    const main = n.routeNativeElement!.querySelector('main')!;
    expect(main.querySelectorAll('app-grafico')).toHaveLength(3);
    expect(main.textContent).toContain('Evolución de animales activos');
    const equipo = [...main.querySelectorAll('nav button')].find(
      (b) => b.textContent?.trim() === 'Cuidadores',
    ) as HTMLButtonElement;
    equipo.click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.textContent).toContain('Cuidador de prueba');
    const editar = [...main.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Editar permisos',
    )!;
    editar.click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(4);
  });

  it('muestra al cuidador solo sus animales y oculta las acciones no autorizadas', async () => {
    const foto = '/api/mascotas/11/fotografia';
    vista.animales[0].mascota.foto_url = foto;
    const n = await abrir('/refugio', 'cuidador');
    const main = n.routeNativeElement!.querySelector('main')!;
    const botones = [...main.querySelectorAll<HTMLButtonElement>('nav button')];
    expect(botones.some((b) => b.textContent?.includes('Cuidadores'))).toBe(false);
    botones.find((b) => b.textContent?.trim() === 'Animales')!.click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.textContent).toContain('Brisa');
    expect(main.textContent).toContain('Nala');
    expect(main.textContent).not.toContain('Coco');
    expect(main.textContent).not.toContain('Registrar entrada');
    expect(main.querySelector('.refugio-lista img')?.getAttribute('src')).toBe(foto);
    main.querySelector<HTMLButtonElement>('button[aria-label="Ver animal: Brisa"]')!.click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.textContent).toContain('Registrar consulta');
    expect(main.querySelector('.refugio-retrato')?.getAttribute('src')).toBe(foto);
    expect(main.textContent).not.toContain('Registrar salida');
    expect(main.textContent).not.toContain('Nuevo tratamiento');
  });

  it('abre Inicio con el resumen y no muestra urgencias en las tarjetas', async () => {
    const n = await abrir('/inicio');
    let main = n.routeNativeElement!.querySelector('main')!;
    expect(main.querySelector('app-estadisticas app-grafico')).not.toBeNull();
    expect(main.querySelector('a[href="/mascotas/estadisticas"]')).not.toBeNull();
    await n.navigateByUrl('/mascotas');
    await n.fixture.whenStable();
    n.detectChanges();
    main = n.routeNativeElement!.querySelector('main')!;
    expect(main.querySelector('.tarjeta-mascota .acceso-emergencia')).toBeNull();
    expect(main.querySelector('a[href="/mascotas/papelera"]')).not.toBeNull();
    expect(n.routeNativeElement?.querySelector('nav a[href="/refugio"]')).toBeNull();
    expect(main.textContent).not.toContain('Adopción');
    await n.navigateByUrl('/refugio');
    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('abre el nuevo refugio vacío sin mostrar ni permitir el espacio Personal', async () => {
    vista.animales = [];
    const n = await abrir('/', 'gestor');
    expect(n.routeNativeElement?.querySelector('main h1')?.textContent).toContain('Refugio nuevo');
    expect(n.routeNativeElement?.querySelector('nav a[href="/historial"]')).toBeNull();
    expect(n.routeNativeElement?.querySelector('nav a[href="/inicio"]')).toBeNull();
    await n.navigateByUrl('/mascotas/1');
    expect(TestBed.inject(Router).url).toBe('/refugio');
  });

  it('encuentra una salida, su documento y la ficha de emergencia del animal', async () => {
    const a = vista.animales[0];
    const id = a.mascota.id;
    const movimiento = 20;
    a.movimientos.push({
      id: movimiento,
      tipo: 'salida',
      fecha: fechaLocal(),
      procedencia_destino: 'Acogida familiar',
      motivo: 'Adopción',
      adopcion: true,
      autor: 'Gestor',
    });
    const n = await abrir(`/refugio/animales/${id}/salida/${movimiento}`, 'gestor');
    expect(n.routeNativeElement?.querySelector('.documento-salida')?.textContent).toContain(
      'Clínica del refugio',
    );
    await n.navigateByUrl(`/refugio?animal=${id}`);
    await n.fixture.whenStable();
    n.detectChanges();
    const main = n.routeNativeElement!.querySelector('main')!;
    expect(main.querySelector('button[aria-pressed="true"]')?.textContent).toContain('Salidas');
    expect(
      main.querySelector(`a[href="/refugio/animales/${id}/salida/${movimiento}"]`),
    ).not.toBeNull();
    expect(main.textContent).toContain('Salida por adopción');
    expect(main.textContent).not.toContain('Preparar traspaso');
    await n.navigateByUrl(`/refugio/animales/${id}/emergencia`);
    await n.fixture.whenStable();
    n.detectChanges();
    expect(n.routeNativeElement?.querySelector('.impresion-clinica')?.textContent).toContain(
      'Clínica del refugio',
    );
    expect(n.routeNativeElement?.querySelector('.impresion-clinica')?.textContent).toContain(
      a.mascota.nombre,
    );
  });
});
