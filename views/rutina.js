// views/rutina.js — editar la rutina: días y ejercicios, guía y datos (respaldo).
import * as db from '../db.js';
import { h, dialogo, confirmar, toast, badgeCambio, fmtNum, limpiarDecimal, numAInput } from '../ui.js';
import { aNumero } from '../logic.js';
import { seccionDatos } from './datos.js';

const SECCIONES = [['dias', 'Días'], ['guia', 'Guía'], ['datos', 'Datos']];

// Estado del módulo: sobrevive a los re-dibujados para no perder sección ni día elegido.
let seccion = 'dias';
let diaId = null;
let estado = null;

export async function render(raiz) {
  const [dias, ejercicios, guia, nota] = await Promise.all([
    db.cargarDias(), db.cargarEjercicios(), db.leerMeta('guia'), db.leerMeta('nota'),
  ]);
  estado = { raiz, dias, ejercicios, guia: guia ?? [], nota: nota ?? '' };
  if (!dias.some((d) => d.id === diaId)) diaId = dias[0]?.id ?? null;
  dibujar();
}

// Re-dibuja conservando la posición de scroll (replaceChildren puede reiniciarla).
function dibujar() {
  const y = window.scrollY;
  const contenido = seccion === 'dias' ? vistaDias() : seccion === 'guia' ? vistaGuia() : vistaDatos();
  estado.raiz.replaceChildren(selectorSeccion(), contenido);
  window.scrollTo(0, y);
}

function selectorSeccion() {
  return h('div', { class: 'seg-grupo rut-secciones', role: 'group', 'aria-label': 'Sección' },
    SECCIONES.map(([id, titulo]) => h('button', {
      type: 'button',
      class: id === seccion ? 'seg activo' : 'seg',
      'aria-pressed': String(id === seccion),
      onclick: () => { seccion = id; dibujar(); window.scrollTo(0, 0); },
    }, titulo)));
}

const diaActual = () => estado.dias.find((d) => d.id === diaId);
const nombreEj = (id) => estado.ejercicios.get(id)?.nombre ?? id;

// ---------- Días ----------

function vistaDias() {
  const dia = diaActual();
  if (!dia) return h('p', { class: 'vacio' }, 'No hay días en la rutina.');
  return h('div', {},
    h('div', { class: 'selector-dias' }, estado.dias.map((d) => h('button', {
      class: d.id === dia.id ? 'dia-btn activo' : 'dia-btn',
      'aria-pressed': String(d.id === dia.id),
      onclick: () => { diaId = d.id; dibujar(); },
    }, h('span', { class: 'dia-num' }, d.nombre), h('span', { class: 'dia-corto' }, d.enfoque.split(':')[0])))),
    h('div', { class: 'cabecera' }, h('h1', {}, dia.nombre), h('p', { class: 'muted' }, dia.enfoque)),
    dia.items.length ? dia.items.map((item, i) => tarjetaItem(dia, item, i)) : h('p', { class: 'vacio' }, 'Este día no tiene ejercicios.'),
    h('button', { class: 'btn primario bloque', onclick: () => elegirEjercicio(dia) }, '+ Agregar ejercicio'),
  );
}

function tarjetaItem(dia, item, i) {
  const ej = estado.ejercicios.get(item.ejercicioId) ?? { nombre: item.ejercicioId, comoHacerlo: '', queSentir: '' };
  const descanso = [item.descanso, item.descansoSeg != null ? `(${item.descansoSeg} s)` : null].filter(Boolean).join(' ');
  return h('article', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cab rut-cab' },
      h('div', { class: 'tarjeta-titulo' }, h('span', { class: 'orden' }, item.orden), h('h3', {}, ej.nombre)),
      h('div', { class: 'tarjeta-meta' }, `${item.series} × ${item.repsMin}–${item.repsMax} reps · RIR ${item.rir}`),
      h('div', { class: 'tarjeta-meta' }, `Descanso: ${descanso}`),
      h('div', { class: 'tarjeta-meta' }, `Peso de partida: ${fmtNum(item.pesoPartida)} kg agregados`),
      h('div', { class: 'tarjeta-meta' }, `Carga: ${item.carga}`),
      item.origenPeso ? h('div', { class: 'tarjeta-meta' }, `Origen del peso: ${item.origenPeso}`) : null,
      h('div', { class: 'tarjeta-pie' }, badgeCambio(item.cambio))),
    h('div', { class: 'rut-cuerpo' },
      ej.comoHacerlo ? h('details', { class: 'info' }, h('summary', {}, 'Cómo hacerlo bien'), h('p', {}, ej.comoHacerlo)) : null,
      ej.queSentir ? h('details', { class: 'info' }, h('summary', {}, 'Qué deberías sentir'), h('p', {}, ej.queSentir)) : null,
      h('div', { class: 'rut-acciones' },
        h('button', { class: 'btn icono', 'aria-label': 'Subir', disabled: i === 0, onclick: () => mover(dia, i, -1) }, '↑'),
        h('button', { class: 'btn icono', 'aria-label': 'Bajar', disabled: i === dia.items.length - 1, onclick: () => mover(dia, i, 1) }, '↓'),
        h('button', { class: 'btn', onclick: () => editar(dia, item) }, 'Editar'),
        h('button', { class: 'btn peligro', onclick: () => quitar(dia, item) }, 'Quitar'))),
  );
}

const renumerar = (dia) => dia.items.forEach((it, n) => { it.orden = n + 1; });

async function persistirDia(dia) {
  try {
    await db.guardar('dias', dia);
    return true;
  } catch (error) {
    toast(`No se pudo guardar: ${error.message}`);
    return false;
  }
}

async function mover(dia, i, delta) {
  const j = i + delta;
  if (j < 0 || j >= dia.items.length) return;
  [dia.items[i], dia.items[j]] = [dia.items[j], dia.items[i]];
  renumerar(dia);
  if (!(await persistirDia(dia))) await render(estado.raiz);
  else dibujar();
}

async function quitar(dia, item) {
  const ok = await confirmar(`¿Quitar "${nombreEj(item.ejercicioId)}" del ${dia.nombre}? El ejercicio sigue en el catálogo.`, { ok: 'Quitar', peligro: true });
  if (!ok) return;
  dia.items = dia.items.filter((it) => it !== item);
  renumerar(dia);
  if (!(await persistirDia(dia))) await render(estado.raiz);
  else { dibujar(); toast('Ejercicio quitado'); }
}

// ---------- Editar ----------

function campoTexto({ etiqueta, valor, inputmode, tipo = 'input' }) {
  const control = tipo === 'textarea'
    ? h('textarea', { class: 'campo', rows: 4 }, valor ?? '')
    : h('input', { class: 'campo texto', type: 'text', autocomplete: 'off', inputmode, value: valor ?? '' });
  return { control, fila: h('label', {}, h('span', { class: 'etiqueta' }, etiqueta), control) };
}

// Campo que solo admite dígitos (o decimal con coma/punto).
function campoNumero(etiqueta, valor, decimal = false) {
  const c = campoTexto({ etiqueta, valor, inputmode: decimal ? 'decimal' : 'numeric' });
  c.control.addEventListener('input', () => {
    const limpio = decimal ? limpiarDecimal(c.control.value) : c.control.value.replace(/\D/g, '');
    if (limpio !== c.control.value) c.control.value = limpio;
  });
  return c;
}

const enteroEn = (texto, min, max = Infinity) => {
  const n = aNumero(texto);
  return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

function editar(dia, item) {
  const ej = estado.ejercicios.get(item.ejercicioId) ?? { id: item.ejercicioId, nombre: item.ejercicioId, comoHacerlo: '', queSentir: '' };
  const f = {
    cambio: campoTexto({ etiqueta: 'Cambio (p. ej. NUEVO, CAMBIO, igual)', valor: item.cambio }),
    series: campoNumero('Series (1–10)', item.series),
    repsMin: campoNumero('Reps mínimas', item.repsMin),
    repsMax: campoNumero('Reps máximas', item.repsMax),
    rir: campoTexto({ etiqueta: 'RIR (texto, p. ej. 1–2)', valor: item.rir }),
    descanso: campoTexto({ etiqueta: 'Descanso (texto, p. ej. 2–3 min)', valor: item.descanso }),
    descansoSeg: campoNumero('Descanso para el temporizador (segundos)', item.descansoSeg),
    pesoPartida: campoNumero('Peso de partida (kg agregados)', numAInput(item.pesoPartida), true),
    carga: campoTexto({ etiqueta: 'Carga', valor: item.carga }),
    nombre: campoTexto({ etiqueta: 'Nombre del ejercicio', valor: ej.nombre }),
    comoHacerlo: campoTexto({ etiqueta: 'Cómo hacerlo bien', valor: ej.comoHacerlo, tipo: 'textarea' }),
    queSentir: campoTexto({ etiqueta: 'Qué deberías sentir', valor: ej.queSentir, tipo: 'textarea' }),
  };
  const v = (clave) => f[clave].control.value;

  const guardar = async () => {
    const series = enteroEn(v('series'), 1, 10);
    const repsMin = enteroEn(v('repsMin'), 1);
    const repsMax = enteroEn(v('repsMax'), 1);
    const descansoSeg = enteroEn(v('descansoSeg'), 0);
    const pesoPartida = aNumero(v('pesoPartida'));
    const nombre = v('nombre').trim();
    const error = series === null ? 'Las series deben ser un entero entre 1 y 10'
      : repsMin === null ? 'Las reps mínimas deben ser un entero desde 1'
      : repsMax === null ? 'Las reps máximas deben ser un entero desde 1'
      : repsMin > repsMax ? 'Las reps mínimas no pueden superar a las máximas'
      : descansoSeg === null ? 'El descanso en segundos debe ser un entero desde 0'
      : pesoPartida === null || pesoPartida < 0 ? 'El peso de partida debe ser un número desde 0'
      : !nombre ? 'El nombre del ejercicio no puede estar vacío'
      : null;
    if (error) { toast(error); return; }

    // Se trabaja sobre copias y se guarda todo junto: si falla, la pantalla no muestra datos que no quedaron guardados.
    const itemNuevo = {
      ...item, cambio: v('cambio').trim(), series, repsMin, repsMax, rir: v('rir').trim(),
      descanso: v('descanso').trim(), descansoSeg, pesoPartida, carga: v('carga').trim(),
    };
    const diaNuevo = { ...dia, items: dia.items.map((it) => (it === item ? itemNuevo : it)) };
    const ejNuevo = { ...ej, nombre, comoHacerlo: v('comoHacerlo').trim(), queSentir: v('queSentir').trim() };
    try {
      await db.guardarVarios([['dias', diaNuevo], ['ejercicios', ejNuevo]]);
    } catch (e) {
      toast(`No se pudo guardar: ${e.message}`);
      return;
    }
    Object.assign(item, itemNuevo);
    estado.ejercicios.set(ejNuevo.id, ejNuevo);
    dlg.close();
    dibujar();
    toast('Cambios guardados ✓');
  };

  const dlg = dialogo([
    h('div', { class: 'dlg-cab' },
      h('h2', {}, 'Editar ejercicio'),
      h('button', { class: 'btn', onclick: () => dlg.close() }, 'Cancelar'),
      h('button', { class: 'btn primario', onclick: guardar }, 'Guardar')),
    h('div', { class: 'dlg-cuerpo' },
      h('p', { class: 'muted' }, `${dia.nombre} · orden ${item.orden}`),
      f.cambio.fila, f.series.fila, f.repsMin.fila, f.repsMax.fila, f.rir.fila, f.descanso.fila,
      f.descansoSeg.fila, f.pesoPartida.fila, f.carga.fila,
      item.origenPeso ? h('p', { class: 'muted' }, `Origen del peso: ${item.origenPeso}`) : null,
      h('p', { class: 'muted rut-aviso' }, 'Los cambios del ejercicio (nombre, cómo hacerlo, qué sentir) afectan a todos los días donde aparece.'),
      f.nombre.fila, f.comoHacerlo.fila, f.queSentir.fila),
  ], { completo: true });
}

// ---------- Agregar ----------

function elegirEjercicio(dia) {
  const usados = new Set(dia.items.map((it) => it.ejercicioId));
  const catalogo = [...estado.ejercicios.values()]
    .filter((e) => !usados.has(e.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const nuevo = campoTexto({ etiqueta: 'O crea uno nuevo (nombre)', valor: '' });

  const crear = () => {
    const nombre = nuevo.control.value.trim();
    if (!nombre) { toast('Escribe el nombre del ejercicio'); return; }
    agregar(dia, { id: idUnico(nombre), nombre, comoHacerlo: '', queSentir: '' }, true);
    dlg.close();
  };

  const dlg = dialogo([
    h('div', { class: 'dlg-cab' },
      h('h2', {}, 'Agregar ejercicio'),
      h('button', { class: 'btn', onclick: () => dlg.close() }, 'Cancelar')),
    h('div', { class: 'dlg-cuerpo' },
      h('span', { class: 'etiqueta' }, 'Del catálogo'),
      catalogo.length
        ? h('div', { class: 'rut-catalogo' }, catalogo.map((e) => h('button', {
          class: 'btn bloque rut-opcion',
          onclick: () => { agregar(dia, e, false); dlg.close(); },
        }, e.nombre)))
        : h('p', { class: 'muted' }, 'Todos los ejercicios del catálogo ya están en este día.'),
      nuevo.fila,
      h('button', { class: 'btn primario bloque rut-crear', onclick: crear }, 'Crear y agregar')),
  ], { completo: true });
}

function slug(texto) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ejercicio';
}

function idUnico(nombre) {
  const base = slug(nombre);
  let id = base;
  for (let n = 2; estado.ejercicios.has(id); n++) id = `${base}-${n}`;
  return id;
}

async function agregar(dia, ej, esNuevo) {
  const item = {
    orden: dia.items.length + 1, ejercicioId: ej.id, cambio: 'NUEVO', series: 3, repsMin: 8, repsMax: 10,
    rir: '1–2', descanso: '2 min', descansoSeg: 120, pesoPartida: 0, carga: 'kg en máquina', origenPeso: '',
  };
  const diaNuevo = { ...dia, items: [...dia.items, item] };
  try {
    await db.guardarVarios(esNuevo ? [['ejercicios', ej], ['dias', diaNuevo]] : [['dias', diaNuevo]]);
  } catch (error) {
    toast(`No se pudo guardar: ${error.message}`);
    return;
  }
  dia.items.push(item);
  if (esNuevo) estado.ejercicios.set(ej.id, ej);
  dibujar();
  editar(dia, item);
}

// ---------- Guía y Datos ----------

function vistaGuia() {
  return h('div', {},
    estado.nota ? h('div', { class: 'tarjeta rut-nota' }, h('p', {}, estado.nota)) : null,
    estado.guia.length
      ? estado.guia.map((g) => h('article', { class: 'tarjeta rut-guia' }, h('h3', {}, g.titulo), h('p', {}, g.texto)))
      : h('p', { class: 'vacio' }, 'No hay guía cargada.'));
}

const vistaDatos = () => seccionDatos();
