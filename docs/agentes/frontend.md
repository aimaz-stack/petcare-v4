# Frontend · Angular

| Para cambiar… | Empieza en… |
| --- | --- |
| URL, título o componente de una pantalla | [`app.routes.ts`](../../frontend/src/app/app.routes.ts) |
| Navegación, cabecera o avisos de conexión | [`estructura.component.ts`](../../frontend/src/app/layouts/estructura.component.ts), [`sesion.guard.ts`](../../frontend/src/app/core/guards/sesion.guard.ts) |
| Sesión, mascota seleccionada o catálogos | [`servicio-aplicacion.ts`](../../frontend/src/app/core/services/servicio-aplicacion.ts) |
| Peticiones HTTP, CSRF o mensajes de error | [`servicio-api.ts`](../../frontend/src/app/core/services/servicio-api.ts), [`app.config.ts`](../../frontend/src/app/app.config.ts) |
| Campos, errores y estados comunes de formularios | [`formulario-campos.component.ts`](../../frontend/src/app/shared/components/formulario-campos.component.ts), [`pagina-api.ts`](../../frontend/src/app/shared/components/pagina-api.ts), `campos-*.ts` en cada módulo |
| Contratos TypeScript de la API | [`shared/models/`](../../frontend/src/app/shared/models/) |
| Idioma, etiquetas o fechas localizadas | [`servicio-idioma.ts`](../../frontend/src/app/core/services/servicio-idioma.ts), [`shared/i18n/`](../../frontend/src/app/shared/i18n/), [`shared/pipes/`](../../frontend/src/app/shared/pipes/) |
| Estilos, tema o adaptación a móvil | [`styles.css`](../../frontend/src/styles.css), [`servicio-tema.ts`](../../frontend/src/app/core/services/servicio-tema.ts) |

## Al editar una pantalla

1. Sigue el estilo de los componentes Angular cercanos: componentes standalone, carga diferida en el router y señales para el estado cuando el módulo ya las usa.
2. Usa rutas relativas al servicio, por ejemplo `api.get('yo')`: `ServicioApi` añade `/api/`, envía cookies y prepara CSRF en las escrituras. No dupliques esa lógica en los componentes.
3. Para textos visibles, usa `traducir` y revisa [`eu.ts`](../../frontend/src/app/shared/i18n/eu.ts). Mantén fuera de las traducciones los nombres y demás datos que introduce la persona usuaria.
4. Comprueba los estados vacío, cargando y con error, y el rol que verá la pantalla. Los datos personales de `ServicioAplicacion` no sustituyen la vista del centro que carga Refugio.

Los dobles de prueba de [`testing/datos-prueba.ts`](../../frontend/src/app/testing/datos-prueba.ts) solo se usan desde pruebas. El código publicado no debe depender de ellos.
