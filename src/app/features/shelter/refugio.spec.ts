import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { ServicioDemoLocal } from '../../core/services/servicio-demo-local';
import { AnimalRefugio, presenteEn, VistaRefugio } from '../../shared/models/refugio';
import { fechaLocal } from '../../shared/models/api';

describe('Pantallas V2 con datos ficticios reales del simulador', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient()] });
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.lang = 'es';
    document.documentElement.classList.remove('tema-oscuro');
  });

  async function abrir(url: string, correo = 'prueba') {
    await TestBed.inject(ServicioDemoLocal).enviar('POST', 'inicio-sesion', {
      correo,
      contrasena: 'Birtlh123.',
    });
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
    const n = await abrir('/refugio', 'refugio');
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
    const n = await abrir('/refugio', 'cuidador-refugio');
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
    main.querySelector<HTMLButtonElement>('button[aria-label="Ver animal: Brisa"]')!.click();
    await n.fixture.whenStable();
    n.detectChanges();
    expect(main.textContent).toContain('Registrar consulta');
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
    await TestBed.inject(ServicioDemoLocal).enviar('POST', 'registro', {
      nombre: 'Nueva cuenta',
      correo: 'refugio@example.test',
      contrasena: 'NuevaClave123',
      contrasena_confirmation: 'NuevaClave123',
      espacio: 'refugio',
      modo_refugio: 'crear',
      nombre_refugio: 'Refugio nuevo',
    });
    const n = await RouterTestingHarness.create('/');
    await n.fixture.whenStable();
    n.detectChanges();
    expect(n.routeNativeElement?.querySelector('main h1')?.textContent).toContain('Refugio nuevo');
    expect(n.routeNativeElement?.querySelector('nav a[href="/historial"]')).toBeNull();
    expect(n.routeNativeElement?.querySelector('nav a[href="/inicio"]')).toBeNull();
    await n.navigateByUrl('/mascotas/1');
    expect(TestBed.inject(Router).url).toBe('/refugio');
  });

  it('encuentra una salida, su documento y la ficha de emergencia del animal', async () => {
    const n = await abrir('/refugio', 'refugio');
    const demo = TestBed.inject(ServicioDemoLocal);
    const { animales } = await demo.get<VistaRefugio>('refugio');
    const a = animales.find((a) => presenteEn(a))!;
    const id = a.mascota.id;
    await demo.enviar('PATCH', `refugio/animales/${id}`, {
      clinica_habitual: 'Clínica del refugio',
    });
    const salida = await demo.enviar<AnimalRefugio>('POST', `refugio/animales/${id}/movimientos`, {
      tipo: 'salida',
      fecha: fechaLocal(),
      procedencia_destino: 'Acogida familiar',
      motivo: 'Adopción',
      adopcion: true,
    });
    const movimiento = salida.movimientos.at(-1)!.id;
    await n.navigateByUrl(`/refugio/animales/${id}/salida/${movimiento}`);
    await n.fixture.whenStable();
    n.detectChanges();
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
