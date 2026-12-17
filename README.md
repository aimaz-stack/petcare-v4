# PetCare V4 · Demo de frontend

Copia independiente del frontend Angular de PetCare. No incluye Laravel, PostgreSQL ni un proxy a la API.

## Arrancar

Desde la raíz de `petcare-v4`, con Node.js compatible con Angular 21:

```powershell
npm ci
npm start
```

Abre [http://127.0.0.1:4201](http://127.0.0.1:4201). La demo usa el puerto 4201 para separar sus datos de los del proyecto original.

- **Personal:** `prueba` (propietario) y `cuidador` (colaborador).
- **Refugio:** `refugio` (gestor) y `cuidador-refugio` (cuidador).
- **Contraseña de las cuentas de prueba:** `Birtlh123.` (incluye el punto final).
- **Emergencia veterinaria:** desde la barra lateral o desde la ficha de una mascota.

## Qué enseñar en la demo

- **Cabecera:** tema claro/oscuro y cambio entre `ES` y `EU`. Ambos se recuerdan en el navegador.
- **Inicio → Dashboard de mascotas:** resumen de los últimos 30 días y acceso a los gráficos con filtros por periodo, mascota y tipo de cuidado.
- **Mis mascotas → Papelera:** el propietario puede recuperar una mascota y su historial durante 30 días. Un ayudante puede pulsar **Dejar de colaborar** en la ficha y recuperar su colaboración desde **Papelera** durante 30 días; el propietario también puede restaurar las colaboraciones que haya revocado. En la papelera se muestra la foto de cada mascota.
- **Ficha y navegación común:** todas las páginas de una mascota (`Ficha`, `Historial veterinario`, `Tratamientos`, `Calendario`, `Compartir` y `Emergencia veterinaria`) comparten la cabecera superior con selector desplegable para cambiar de mascota, manteniendo la hoja de cuidados debajo de la ficha.
- **Historial veterinario y pesos:** al crear una mascota o actualizar su peso en la ficha se registra automáticamente una entrada en su histórico de pesos, que se muestra en una tabla ordenada cronológicamente y en un gráfico de evolución.
- **Colaboradores:** con `prueba`, abre una ficha → **Compartir** para invitar a un ayudante (o usa **Añadir mascota como ayudante** en **Mis mascotas**). Prueba los permisos existentes de `cuidador` en Ámbar y Nori. El ayudante puede marcar una tarea con permiso; el propietario la confirma o reabre desde Calendario.
- **Calendario:** con `prueba`, filtra por Ámbar para ver una tarea pendiente de confirmación, visitas y el aviso de stock. Con `cuidador`, Nori tiene una tarea que puedes enviar a confirmación.
- **Tratamientos:** aparecen primero los tratamientos de tipo `medicamento` y después los de `cuidado`. Cuando hay dosis atrasadas se muestra cuántas faltan y desde cuándo, con botón **Administrar** para registrar o descartar dosis antiguas (en cuidados solo se mantiene pendiente la última). El stock no permite saldo negativo y se ajusta directamente con **Cambiar stock**; el **Aviso de reposición** también se muestra en **Inicio** y en las tarjetas de **Mis mascotas**. El agotamiento es una estimación a partir de la pauta, no una recomendación de medicación.
- **Urgencias:** desde la tarjeta de Ámbar, abre **Emergencia veterinaria** y prueba **Imprimir / Guardar PDF**. Los teléfonos, condiciones y productos del ejemplo son ficticios.
- **Refugio:** entra con `refugio`. En **Animales** puedes editar las fichas y abrir la ficha de emergencia. En **Salidas** se conservan los animales que han salido y su historial, y se puede imprimir cada documento de salida o registrar un reingreso.
- **Adopciones:** marca **Salida por adopción** al registrar el movimiento. La ficha y el historial permanecen en el refugio. Puedes encontrarlos con **Salidas → Solo adopciones** e imprimir o guardar el documento de entrega en PDF. No se crean fichas personales.
- **Registro y equipo:** elige **Personal** o **Refugio** al crear tu cuenta. En Refugio puedes crear un centro nuevo o unirte mediante un código de un solo uso vinculado a tu correo. La persona gestora lo genera en **Cuidadores → Invitar a un cuidador** y elige qué animales y permisos asignar. `cuidador-refugio` empieza con acceso restringido a Brisa y Nala.
- **Mapa de entidades:** abre [mapa_modulo/index.html](mapa_modulo/index.html) directamente o desde [localhost](http://127.0.0.1:4201/mapa_modulo/index.html). Busca por nombre o campo, filtra por módulo y selecciona una entidad para ver sus relaciones.

## Datos y compilación

Los datos ficticios y los cambios se conservan en el almacenamiento local al recargar y al cerrar sesión. Desde **Mi cuenta** se pueden exportar los registros visibles; la cuenta gestora también puede restablecer la demo. La sesión dura ocho horas, o treinta días al marcar «Recordar». Los permisos son una simulación local: no protegen datos reales ni se sincronizan entre navegadores.

Al entrar, la aplicación añade una sola vez el conjunto ampliado de ejemplos (7 mascotas personales y 12 animales de refugio adicionales), sin sobrescribir fichas ni permisos previos. Los catálogos también se inicializan conservando las razas registradas. El calendario puede consultar hasta 366 días de dosis y la impresión clínica ofrece un resumen acotado: si hay más registros, remite a la vista clínica completa.

`npm run build` también genera una demo sin API. Se puede publicar el contenido de `dist/petcare/browser` en un servidor estático con redirección de las rutas de Angular a `index.html`. Para comprobar el proyecto localmente: `npm test -- --watch=false`.
