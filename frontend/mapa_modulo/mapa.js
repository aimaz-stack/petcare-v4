'use strict';

const modulos = {
  cuenta: 'Cuentas',
  mascotas: 'Mis mascotas',
  refugio: 'Modo refugio',
  cuidados: 'Cuidados y paneles',
};

const entidad = (id, nombre, modulo, fila, columna, tipo, descripcion, campos, origen) =>
  ({ id, nombre, modulo, fila, columna, tipo, descripcion, campos: campos.split(' · '), origen });

const modelos = 'shared/models/api.ts';
const refugio = 'shared/models/refugio.ts';
const entidades = [
  entidad('sesion', 'Sesión de servidor', 'cuenta', 0, 0, 'Sesión', 'Laravel identifica la sesión a partir de una cookie. Los datos de sesión se conservan en PostgreSQL.', 'id · user_id · last_activity', 'PostgreSQL: sessions'),
  entidad('cuenta', 'Cuenta / Usuario', 'cuenta', 0, 1, 'Guardada', 'La cuenta pertenece al espacio personal o al espacio de refugio.', 'id · name · email · espacio', 'PostgreSQL: users'),
  entidad('colaborador', 'Colaborador', 'mascotas', 0, 2, 'Guardada', 'Relaciona una persona con una mascota personal. Un ayudante lee por defecto; sus permisos pueden habilitar ficha, historial, tratamientos, dosis o agenda.', 'usuario_id · mascota_id · permiso · permisos[]', modelos),
  entidad('mascota', 'Mascota', 'mascotas', 0, 3, 'Guardada', 'Ficha del espacio personal: identificación, señales sanitarias básicas y vínculo con la cuenta propietaria.', 'id · propietario_id · especie_id · nombre · microchip · peso_actual_kg · observaciones', modelos),
  entidad('codigo', 'Código de invitación', 'mascotas', 0, 4, 'Guardada', 'Invitación para colaborar con una mascota. Caduca a los 20 minutos y solo se puede usar una vez.', 'id · animal_id · permisos · creado_por_id · caduca_en · usado_en · cancelado_en', 'PostgreSQL: invitaciones_mascota'),
  entidad('cuidador', 'Cuidador y alcance', 'refugio', 1, 0, 'Guardada', 'Acceso de una cuenta al centro. Puede abarcar todos los animales o solo los asignados, con permisos separados para movimientos, consultas, tratamientos y dosis.', 'usuario_id · todos · animal_ids[] · permisos[]', refugio),
  entidad('refugio', 'Refugio / Santuario', 'refugio', 1, 1, 'Guardada', 'Cada centro tiene su propia cuenta gestora, animales y equipo, separados de los demás centros y del espacio personal.', 'id · nombre · gestor_id', 'PostgreSQL: refugios'),
  entidad('animal', 'Animal de refugio', 'refugio', 1, 2, 'Guardada', 'Ficha de animal dentro del centro. Reutiliza el formato de ficha básica, pero no aparece en el listado personal. Los cuidados se gestionan individualmente.', 'mascota (ficha base) · estado · movimientos[]', refugio),
  entidad('especie', 'Especie', 'mascotas', 1, 3, 'Catálogo', 'Catálogo de referencia para clasificar tanto mascotas personales como animales del centro.', 'id · nombre · codigo', modelos),
  entidad('movimiento', 'Movimiento', 'refugio', 1, 4, 'Guardada', 'Entrada o salida de un animal. El último movimiento indica si sigue en el centro; una nueva entrada permite reingresar sin borrar el historial.', 'id · tipo · fecha · procedencia_destino · motivo · autor', refugio),
  entidad('auditoria', 'Auditoría', 'cuidados', 2, 0, 'Guardada', 'Registra acciones y cambios vinculados a una ficha: autor, momento, motivo y valores anteriores y nuevos.', 'animal_id · entidad_tipo · entidad_id · accion · autor · ocurrido_en · valores', 'PostgreSQL: auditorias'),
  entidad('historial', 'Registro sanitario', 'cuidados', 2, 1, 'Guardada', 'Incluye consultas, vacunas, desparasitaciones y alergias en el espacio personal. El refugio registra sus consultas en este mismo modelo.', 'id · mascota_id · clase · titulo · fecha · creado_por_id', modelos),
  entidad('agenda', 'Cita o tarea', 'cuidados', 2, 2, 'Guardada', 'Una tarea marcada por un ayudante queda pendiente de confirmación. Un propietario puede confirmarla o reabrirla. El refugio conserva su propio flujo de citas.', 'id · animal_id · responsable_id · estado · realizado_por_ayudante_id · realizado_en', 'PostgreSQL: agenda'),
  entidad('evento', 'Evento de calendario', 'cuidados', 2, 3, 'Calculada', 'Proyección de citas, tareas, previsiones de vacuna o desparasitación, dosis y avisos de reposición de stock.', 'clave · mascota_id · tipo · fecha · instante · estado · datos', modelos),
  entidad('tratamiento', 'Tratamiento', 'cuidados', 3, 0, 'Guardada', 'Plan individual de medicación o de cuidado. Puede estar en curso, finalizado o cancelado, y conserva las versiones anteriores de su pauta.', 'id · mascota_id · tipo · estado · version_actual · versiones[]', modelos),
  entidad('pauta', 'Versión de pauta', 'cuidados', 3, 1, 'Guardada', 'Define las indicaciones y los horarios durante un periodo de vigencia. Cambiar una pauta crea una nueva versión.', 'id · numero_version · indicaciones · tipo_frecuencia · horarios · vigor_desde_en · vigor_hasta_en', modelos),
  entidad('dosis', 'Dosis programada', 'cuidados', 3, 2, 'Calculada', 'Laravel calcula cada dosis según la versión de pauta y el intervalo consultado. El resultado registrado se guarda aparte.', 'dosis_clave · tratamiento_id · version_tratamiento_id · fecha_hora_programada · estado', 'backend/app/Support/Tratamientos.php'),
  entidad('resolucion', 'Resolución de dosis', 'cuidados', 3, 3, 'Guardada', 'Resultado individual de la dosis (administrada u omitida). Puede guardar quién la realizó, cuándo y las observaciones.', 'id · version_tratamiento_id · estado · registrado_por_id · fecha_hora_real', 'PostgreSQL: resoluciones_dosis'),
  entidad('dashboard', 'Indicadores del panel', 'cuidados', 3, 4, 'Calculada', 'En Mis mascotas agrupa cuidados y actividad sanitaria. En el refugio resume estados, entradas, salidas y la evolución del número de animales activos.', 'periodo · filtros · agregados', 'features/dashboard/estadisticas.component.ts y features/shelter/refugio.component.ts'),
  entidad('medicamento', 'Medicamento', 'cuidados', 4, 0, 'Catálogo', 'Producto reutilizable para tratamientos personales y del centro. El formato define la unidad utilizada por su pauta y stock.', 'id · nombre · principio_activo · formato · unidades_por_envase', 'shared/models/catalogos.ts'),
  entidad('stock', 'Stock del tratamiento', 'cuidados', 4, 1, 'Guardada', 'Inventario independiente por tratamiento. La cantidad disponible se obtiene de la suma de movimientos. La antelación configurable genera un aviso al aproximarse el agotamiento estimado.', 'dias_antelacion_aviso · movimientos[] · resoluciones_incluidas_en_saldo[]', 'shared/models/catalogos.ts'),
  entidad('movimiento-stock', 'Movimiento de stock', 'cuidados', 4, 2, 'Guardada', 'Saldo inicial, reposición o ajuste de dosis. La resolución vinculada permite corregir el descuento sin recontar la toma.', 'id · cantidad · fecha · motivo · autor · resolucion_id', 'shared/models/catalogos.ts'),
  entidad('raza', 'Raza', 'mascotas', 4, 3, 'Catálogo', 'Raza normalizada dentro de una especie. Es opcional en la ficha personal y del refugio.', 'id · especie_id · nombre', 'shared/models/catalogos.ts'),
  entidad('emergencia', 'Presentación clínica', 'cuidados', 4, 4, 'Calculada', 'Hoja de emergencia visible para miembros de la mascota: identificación, alertas, últimas administraciones y contactos compartidos voluntariamente.', 'identificación · datos clínicos · ultima_toma_en · contactos de emergencia', 'features/emergency/emergencia.component.ts'),
];

const relacion = (desde, hasta, nombre, cardinalidad, calculada = false) => ({ desde, hasta, nombre, cardinalidad, calculada });
const relaciones = [
  relacion('cuenta', 'sesion', 'La sesión referencia la cuenta activa', '1 → 0..n'),
  relacion('cuenta', 'mascota', 'Es propietaria principal', '1 → 0..n'),
  relacion('cuenta', 'colaborador', 'Obtiene un acceso por mascota', '1 → 0..n'),
  relacion('colaborador', 'mascota', 'Aplica el rol y las casillas de permiso a la mascota', 'n → 1'),
  relacion('mascota', 'codigo', 'Permite generar invitaciones', '1 → 0..n'),
  relacion('codigo', 'colaborador', 'Al aceptarlo, concede un acceso', '1 → 0..1'),
  relacion('cuenta', 'cuidador', 'Recibe acceso al centro', '1 → 0..1'),
  relacion('refugio', 'cuidador', 'Contiene las asignaciones del equipo', '1 → 0..n'),
  relacion('refugio', 'animal', 'Agrupa sus animales', '1 → 0..n'),
  relacion('cuidador', 'animal', 'Ve todos los animales o los asignados', 'n ↔ n'),
  relacion('animal', 'movimiento', 'Conserva entradas, salidas y reingresos', '1 → 1..n'),
  relacion('especie', 'animal', 'Clasifica la ficha del centro', '1 → 0..n'),
  relacion('especie', 'mascota', 'Clasifica la ficha personal', '1 → 0..n'),
  relacion('mascota', 'historial', 'Tiene registros sanitarios', '1 → 0..n'),
  relacion('animal', 'historial', 'Tiene consultas del centro', '1 → 0..n'),
  relacion('mascota', 'agenda', 'Tiene citas y tareas', '1 → 0..n'),
  relacion('animal', 'agenda', 'Tiene citas sanitarias del centro', '1 → 0..n'),
  relacion('mascota', 'tratamiento', 'Tiene pautas de cuidado', '1 → 0..n'),
  relacion('animal', 'tratamiento', 'Tiene pautas individuales del centro', '1 → 0..n'),
  relacion('tratamiento', 'pauta', 'Conserva el historial de versiones', '1 → 1..n'),
  relacion('pauta', 'dosis', 'Calcula las dosis de un intervalo', '1 → 0..n', true),
  relacion('dosis', 'resolucion', 'Vincula su resultado si se registra', '1 → 0..1'),
  relacion('mascota', 'auditoria', 'Recoge cambios del espacio personal', '1 → 0..n'),
  relacion('animal', 'auditoria', 'Puede dejar cambios en sus cuidados', '1 → 0..n'),
  relacion('historial', 'evento', 'Proyecta próximas vacunas y desparasitaciones', '1 → 0..1', true),
  relacion('agenda', 'evento', 'Proyecta la cita o tarea planificada', '1 → 1', true),
  relacion('dosis', 'evento', 'Proyecta la dosis planificada', '1 → 1', true),
  relacion('historial', 'dashboard', 'Aporta consultas al panel personal', 'Agregación', true),
  relacion('evento', 'dashboard', 'Aporta estados de cuidados al panel personal', 'Agregación', true),
  relacion('resolucion', 'dashboard', 'Aporta dosis registradas al panel personal', 'Agregación', true),
  relacion('animal', 'dashboard', 'Aporta la distribución del estado actual', 'Agregación', true),
  relacion('movimiento', 'dashboard', 'Aporta la evolución de entradas y salidas', 'Agregación', true),
  relacion('especie', 'raza', 'Organiza las razas de la especie', '1 → 0..n'),
  relacion('raza', 'mascota', 'Clasifica opcionalmente la ficha personal', '0..1 → 0..n'),
  relacion('raza', 'animal', 'Clasifica opcionalmente la ficha del centro', '0..1 → 0..n'),
  relacion('medicamento', 'tratamiento', 'Identifica el producto y la unidad de su pauta', '1 → 0..n'),
  relacion('tratamiento', 'stock', 'Puede controlar un inventario independiente', '1 → 0..1'),
  relacion('stock', 'movimiento-stock', 'Conserva reposiciones y ajustes', '1 → 1..n'),
  relacion('resolucion', 'movimiento-stock', 'Origina el descuento o la corrección de inventario', '1 → 0..n'),
  relacion('stock', 'evento', 'Estima el agotamiento y proyecta el aviso', '1 → 0..1', true),
  relacion('mascota', 'emergencia', 'Aporta la identificación', '1 → 1', true),
  relacion('cuenta', 'emergencia', 'Aporta teléfonos compartidos por propietarios', 'Agregación', true),
  relacion('historial', 'emergencia', 'Aporta alertas y antecedentes clínicos', 'Agregación', true),
  relacion('resolucion', 'emergencia', 'Aporta la última toma administrada', 'Agregación', true),
];

const porId = new Map(entidades.map(e => [e.id, e]));
const botones = new Map();
const lienzo = document.querySelector('#lienzo');
const svg = document.querySelector('#conexiones');
const detalle = document.querySelector('#detalle');
const limpiar = document.querySelector('#limpiar-seleccion');
const buscar = document.querySelector('#buscar');
const resumen = document.querySelector('#resumen');
const ancho = 150;
const alto = 59;
let modulo = 'todo';
let seleccion = null;
let coincidencias = [];

function nodo(etiqueta, texto, clase) {
  const elemento = document.createElement(etiqueta);
  if (texto) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
}

function elementoSvg(etiqueta, atributos) {
  const elemento = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) elemento.setAttribute(clave, valor);
  return elemento;
}

function posicion(e) {
  return { x: 23 + e.columna * 185, y: 38 + e.fila * 121 };
}

function trazado(r, i) {
  const a = porId.get(r.desde), b = porId.get(r.hasta);
  const p = posicion(a), q = posicion(b), desplazamiento = (i % 5 - 2) * 4;
  const h = alto / 2 + desplazamiento;
  const w = ancho / 2 + desplazamiento;
  if (a.fila === b.fila && Math.abs(a.columna - b.columna) === 1) {
    const derecha = p.x < q.x;
    return `M${p.x + (derecha ? ancho : 0)} ${p.y + h} H${q.x + (derecha ? 0 : ancho)}`;
  }
  if (a.fila === b.fila) {
    const canal = p.y - 7 - (i % 4) * 4;
    return `M${p.x + w} ${p.y} V${canal} H${q.x + w} V${q.y}`;
  }
  const abajo = p.y < q.y;
  const inicio = p.y + (abajo ? alto : 0), final = q.y + (abajo ? 0 : alto);
  const canal = inicio + (abajo ? 1 : -1) * (12 + (i % 5) * 5);
  if (Math.abs(a.fila - b.fila) === 1) return `M${p.x + w} ${inicio} V${canal} H${q.x + w} V${final}`;
  const pasillo = q.x - 7 - (i % 4) * 4;
  const salida = final + (abajo ? -1 : 1) * (12 + (i % 3) * 5);
  return `M${p.x + w} ${inicio} V${canal} H${pasillo} V${salida} H${q.x + w} V${final}`;
}

function dibujar() {
  const anchura = 935, altura = 605;
  Object.assign(lienzo.style, { width: `${anchura}px`, height: `${altura}px` });
  svg.setAttribute('viewBox', `0 0 ${anchura} ${altura}`);
  const defs = elementoSvg('defs', {});
  const punta = elementoSvg('marker', { id: 'flecha', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' });
  punta.append(elementoSvg('path', { d: 'M0 0 L8 4 L0 8 Z', fill: 'context-stroke' }));
  defs.append(punta);
  svg.append(defs);
  ['CUENTAS Y MASCOTAS PERSONALES', 'REFUGIO Y SANTUARIO', 'HISTORIAL Y AGENDA', 'TRATAMIENTOS, DOSIS E INDICADORES', 'CATÁLOGOS, INVENTARIO Y EMERGENCIA'].forEach((titulo, i) => {
    const franja = nodo('div', titulo, 'franja');
    Object.assign(franja.style, { top: `${8 + i * 121}px`, height: '110px' });
    lienzo.append(franja);
  });
  for (const [i, r] of relaciones.entries()) {
    const path = elementoSvg('path', {
      d: trazado(r, i), class: `vinculo${r.calculada ? ' calculado' : ''}`,
      'marker-end': 'url(#flecha)', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    });
    if (r.cardinalidad === 'n ↔ n') path.setAttribute('marker-start', 'url(#flecha)');
    svg.append(path);
    r.trazo = path;
  }
  for (const e of entidades) {
    const p = posicion(e);
    const boton = nodo('button', null, `entidad ${e.modulo}${e.tipo === 'Calculada' ? ' calculada' : ''}`);
    Object.assign(boton.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${ancho}px`, height: `${alto}px` });
    boton.type = 'button';
    boton.setAttribute('aria-controls', 'detalle');
    boton.append(nodo('strong', e.nombre), nodo('small', e.tipo));
    boton.addEventListener('click', () => elegir(seleccion === e.id ? null : e.id));
    botones.set(e.id, boton);
    lienzo.append(boton);
  }
}

const normalizar = texto => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function actualizar() {
  const texto = normalizar(buscar.value);
  coincidencias = entidades.filter(e =>
    (modulo === 'todo' || e.modulo === modulo) &&
    (!texto || normalizar([e.nombre, e.id, ...e.campos].join(' ')).includes(texto)));
  const visibles = new Set(coincidencias.map(e => e.id));
  const adyacentes = new Set(seleccion ? [seleccion] : visibles);
  if (seleccion) for (const r of relaciones) {
    if (r.desde === seleccion) adyacentes.add(r.hasta);
    if (r.hasta === seleccion) adyacentes.add(r.desde);
  }
  for (const [id, boton] of botones) {
    boton.classList.toggle('atenuada', !adyacentes.has(id));
    boton.setAttribute('aria-pressed', String(seleccion === id));
  }
  for (const r of relaciones) {
    const destacado = seleccion !== null && (r.desde === seleccion || r.hasta === seleccion);
    r.trazo.classList.toggle('destacado', destacado);
    r.trazo.classList.toggle('atenuado', seleccion ? !destacado : !visibles.has(r.desde) && !visibles.has(r.hasta));
  }
  limpiar.hidden = !seleccion;
  const total = coincidencias.length;
  resumen.textContent = seleccion
    ? `Seleccionada: ${porId.get(seleccion).nombre}`
    : total === entidades.length ? `${total} entidades · ${relaciones.length} relaciones`
      : total === 0 ? 'Sin coincidencias' : `${total} ${total === 1 ? 'entidad' : 'entidades'} en el filtro`;
}

function mostrarDetalle() {
  detalle.replaceChildren();
  const e = porId.get(seleccion);
  if (!e) {
    const titulo = nodo('h2', 'Cómo leer el mapa');
    titulo.id = 'titulo-detalle';
    detalle.append(titulo,
      nodo('p', 'Elige una entidad para ver qué guarda, con qué entidades se relaciona y dónde está definida. Las demás quedan atenuadas.'),
      nodo('h3', 'Cardinalidad'),
      nodo('p', '1 significa exactamente uno; 0..1, ninguno o uno; 0..n, ninguno o varios; 1..n, uno o varios.'),
      nodo('h3', 'Qué distingue el mapa'),
      nodo('p', 'Una dosis programada, un evento de calendario y los indicadores se calculan. No son tablas de una base de datos.'),
      nodo('p', 'Puedes moverte por el mapa con Tab y quitar la selección con Escape.'));
    return;
  }
  const titulo = nodo('h2', e.nombre);
  titulo.id = 'titulo-detalle';
  detalle.append(nodo('span', `${modulos[e.modulo]} · ${e.tipo}`, 'etiqueta'), titulo, nodo('p', e.descripcion), nodo('h3', 'Campos principales'));
  const campos = nodo('ul', null, 'campos');
  for (const campo of e.campos) {
    const li = nodo('li');
    li.append(nodo('code', campo));
    campos.append(li);
  }
  detalle.append(campos, nodo('h3', 'Relaciones directas'));
  const lista = nodo('ul', null, 'relaciones');
  for (const r of relaciones.filter(r => r.desde === e.id || r.hasta === e.id)) {
    const saliente = r.desde === e.id;
    const otra = porId.get(saliente ? r.hasta : r.desde);
    const boton = nodo('button');
    const li = nodo('li');
    boton.type = 'button';
    boton.append(nodo('strong', `${saliente ? '→' : '←'} ${otra.nombre}`),
      nodo('span', `${r.nombre} · ${r.cardinalidad}${r.calculada ? ' · derivada' : ''}`));
    boton.addEventListener('click', () => elegir(otra.id, true));
    li.append(boton);
    lista.append(li);
  }
  const origen = nodo('p');
  origen.append(nodo('code', e.origen));
  detalle.append(lista, nodo('h3', 'Referencia'), origen);
}

function elegir(id, enfocar = false) {
  seleccion = id;
  actualizar();
  mostrarDetalle();
  if (enfocar && id) {
    const boton = botones.get(id);
    boton.focus({ preventScroll: true });
    boton.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}

dibujar();
elegir(null);
for (const filtro of document.querySelectorAll('[data-modulo]')) filtro.addEventListener('click', () => {
  modulo = filtro.dataset.modulo;
  for (const vecino of document.querySelectorAll('[data-modulo]')) vecino.setAttribute('aria-pressed', String(filtro === vecino));
  elegir(null);
});
buscar.addEventListener('input', () => elegir(null));
buscar.form.addEventListener('submit', evento => {
  evento.preventDefault();
  if (coincidencias.length) elegir(coincidencias[0].id, true);
});
limpiar.addEventListener('click', () => {
  const anterior = seleccion;
  elegir(null);
  botones.get(anterior)?.focus();
});
document.addEventListener('keydown', evento => {
  if (evento.key === 'Escape' && seleccion) elegir(null);
});
