// views/hoy.js — pantalla Entrenar: elegir día, registrar series y guardar la sesión.
import * as db from '../db.js';
import {
  h, confirmar, toast, numAInput, chipRecomendacion, badgeCambio, campoKg, campoReps, selectorRir,
} from '../ui.js';
import { aNumero, historialEjercicio, recomendacion, siguienteDia, ordenarSesiones, valoresSugeridos } from '../logic.js';
import { iniciarDescanso, detenerDescanso } from '../timer.js';

// Borrador: { diaId, ejercicios: { [ejercicioId]: { series: [{ kg, reps, hecha }], rir, notas } } }
// Guarda el texto tal como se escribe (p. ej. "14,") y se convierte a número solo al terminar.
let estado = null;
let guardadoPendiente = null;

// Si Android manda la app a segundo plano, guarda de inmediato lo pendiente.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && guardadoPendiente) guardarBorrador();
});

let ultimoRender = 0;

export async function render(raiz) {
  const turno = ++ultimoRender;
  const [dias, ejercicios, sesiones, borrador] = await Promise.all([
    db.cargarDias(), db.cargarEjercicios(), db.cargarSesiones(), db.leerMeta('borrador'),
  ]);
  if (turno !== ultimoRender) return undefined; // un render más nuevo de Hoy ya tomó el control del estado
  const ordenadas = ordenarSesiones(sesiones);
  const sugerido = siguienteDia(dias.map((d) => d.id), ordenadas.at(-1)?.diaId);
  const borradorValido = borrador && dias.some((d) => d.id === borrador.diaId);
  estado = {
    raiz, dias, ejercicios, sesiones: ordenadas, sugerido,
    borrador: borradorValido ? borrador : { diaId: sugerido, ejercicios: {} },
    abierto: null,
  };
  dibujar();
  const propio = estado;
  return async () => {
    if (estado !== propio) return;
    await guardarBorrador();
    if (estado === propio) estado = null;
  };
}

const diaActual = () => estado.dias.find((d) => d.id === estado.borrador.diaId);

function entradaBorrador(item) {
  const e = (estado.borrador.ejercicios[item.ejercicioId] ??= { series: [], rir: '', notas: '' });
  while (e.series.length < item.series) e.series.push({ kg: '', reps: '', hecha: false });
  return e;
}

function entradaTieneDatos(e) {
  return !!e && (e.series.some((s) => s.kg !== '' || s.reps !== '') || e.rir !== '' || e.notas.trim() !== '');
}

const borradorTieneDatos = () => Object.values(estado?.borrador.ejercicios ?? {}).some(entradaTieneDatos);

function programarGuardado() {
  clearTimeout(guardadoPendiente);
  guardadoPendiente = setTimeout(guardarBorrador, 400);
}

async function guardarBorrador() {
  clearTimeout(guardadoPendiente);
  guardadoPendiente = null;
  if (!estado) return;
  if (borradorTieneDatos()) await db.escribirMeta('borrador', estado.borrador);
  else await db.borrarMeta('borrador');
}

function dibujar() {
  const dia = diaActual();
  estado.raiz.replaceChildren(
    h('div', { class: 'selector-dias' }, estado.dias.map((d) => h('button', {
      class: d.id === dia.id ? 'dia-btn activo' : 'dia-btn',
      'aria-pressed': String(d.id === dia.id),
      onclick: () => cambiarDia(d.id),
    }, h('span', { class: 'dia-num' }, d.nombre), h('span', { class: 'dia-corto' }, d.enfoque.split(':')[0])))),
    h('div', { class: 'cabecera' },
      h('div', { class: 'cabecera-fila' }, h('h1', {}, dia.nombre), dia.id === estado.sugerido ? h('span', { class: 'chip acento' }, 'Sugerido') : null),
      h('p', { class: 'muted' }, dia.enfoque)),
    h('div', {}, dia.items.map(tarjeta)),
    h('button', { class: 'btn primario grande bloque terminar', onclick: terminarSesion }, 'Terminar sesión'),
  );
}

function tarjeta(item) {
  const ej = estado.ejercicios.get(item.ejercicioId) ?? { nombre: item.ejercicioId, comoHacerlo: '', queSentir: '' };
  const ultima = historialEjercicio(estado.sesiones, item.ejercicioId).at(-1)?.entrada ?? null;
  const recPrevia = ultima ? recomendacion(ultima.series, ultima.repsMin, ultima.repsMax) : null;
  const sugeridos = valoresSugeridos(item, ultima);
  const e = entradaBorrador(item);
  const series = e.series.slice(0, item.series);

  const progreso = h('span', { class: 'progreso-series' });
  const actualizarProgreso = () => {
    const hechas = series.filter((s) => s.hecha).length;
    progreso.textContent = hechas ? `✓ ${hechas}/${item.series}` : '';
    card.classList.toggle('completa', hechas === item.series);
  };

  const camposKg = [];
  const filas = series.map((s, i) => {
    const sug = sugeridos[i];
    const kg = campoKg({
      valor: s.kg, placeholder: sug.kg != null ? numAInput(sug.kg) : 'kg', etiqueta: `Serie ${i + 1}, kg`,
      alCambiar: (v) => { s.kg = v; programarGuardado(); },
    });
    camposKg.push(kg);
    const reps = campoReps({
      valor: s.reps, placeholder: String(sug.reps), etiqueta: `Serie ${i + 1}, reps`,
      alCambiar: (v) => { s.reps = v; programarGuardado(); },
    });
    const check = h('button', {
      class: s.hecha ? 'check hecha' : 'check', 'aria-pressed': String(s.hecha), 'aria-label': `Serie ${i + 1} hecha`,
      onclick: () => {
        s.hecha = !s.hecha;
        if (s.hecha) {
          // kg vacío = usé lo sugerido: así basta con anotar las reps.
          if (s.kg === '' && sug.kg != null) { s.kg = numAInput(sug.kg); kg.value = s.kg; }
          iniciarDescanso(item.descansoSeg, `Descanso · ${ej.nombre}`);
        }
        check.classList.toggle('hecha', s.hecha);
        check.setAttribute('aria-pressed', String(s.hecha));
        actualizarProgreso();
        programarGuardado();
      },
    }, '✓');
    return h('div', { class: 'fila-serie' }, h('span', { class: 'n-serie' }, i + 1), kg, reps, check);
  });

  const copiar = ultima ? h('button', {
    class: 'btn chico',
    onclick: () => {
      series.forEach((s, i) => { s.kg = numAInput(sugeridos[i].kg); camposKg[i].value = s.kg; });
      programarGuardado();
      toast('kg copiados de la última sesión');
    },
  }, 'Copiar última sesión') : null;

  const cuerpo = h('div', { class: 'tarjeta-cuerpo' },
    ej.comoHacerlo ? h('details', { class: 'info' }, h('summary', {}, 'Cómo hacerlo bien'), h('p', {}, ej.comoHacerlo)) : null,
    ej.queSentir ? h('details', { class: 'info' }, h('summary', {}, 'Qué deberías sentir'), h('p', {}, ej.queSentir)) : null,
    h('div', { class: 'series' },
      h('div', { class: 'series-cab' }, h('span', {}, '#'), h('span', {}, 'kg'), h('span', {}, 'reps'), h('span', {}, 'hecha')),
      filas,
      copiar ? h('div', { class: 'acciones-fila' }, copiar) : null),
    h('label', { class: 'etiqueta' }, 'RIR de la última serie'),
    selectorRir(e.rir, (v) => { e.rir = v; programarGuardado(); }),
    h('label', { class: 'etiqueta' }, 'Notas'),
    h('textarea', {
      class: 'campo', rows: 2, placeholder: 'Opcional', value: e.notas,
      oninput: (ev) => { e.notas = ev.target.value; programarGuardado(); },
    }),
  );

  const cabecera = h('button', { class: 'tarjeta-cab', 'aria-expanded': 'false', onclick: () => alternar(card) },
    h('div', { class: 'tarjeta-titulo' }, h('span', { class: 'orden' }, item.orden), h('h3', {}, ej.nombre)),
    h('div', { class: 'tarjeta-meta' }, `${item.series} × ${item.repsMin}–${item.repsMax} reps · RIR ${item.rir} · ${item.descanso}`),
    h('div', { class: 'tarjeta-meta' }, `Carga: ${item.carga} · kg agregados`),
    h('div', { class: 'tarjeta-pie' }, badgeCambio(item.cambio), chipRecomendacion(recPrevia, 'Última vez: '), progreso),
  );

  const card = h('article', { class: 'tarjeta', 'data-ej': item.ejercicioId }, cabecera, cuerpo);
  actualizarProgreso();
  if (estado.abierto === item.ejercicioId) abrir(card, false);
  return card;
}

// Acordeón: abrir un ejercicio cierra el anterior, para no tener que hacer scroll de más con una mano.
function alternar(card) {
  const yaAbierta = card.classList.contains('abierta');
  estado.raiz.querySelectorAll('.tarjeta.abierta').forEach(cerrar);
  if (yaAbierta) { estado.abierto = null; return; }
  abrir(card, true);
}

function abrir(card, desplazar) {
  card.classList.add('abierta');
  card.querySelector('.tarjeta-cab').setAttribute('aria-expanded', 'true');
  estado.abierto = card.dataset.ej;
  if (desplazar) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cerrar(card) {
  card.classList.remove('abierta');
  card.querySelector('.tarjeta-cab').setAttribute('aria-expanded', 'false');
}

async function cambiarDia(diaId) {
  if (diaId === estado.borrador.diaId) return;
  const destino = estado.dias.find((d) => d.id === diaId);
  if (borradorTieneDatos()) {
    const ok = await confirmar(
      `Tienes datos sin guardar del ${diaActual().nombre}. ¿Descartarlos y cambiar al ${destino.nombre}?`,
      { ok: 'Descartar', peligro: true },
    );
    if (!ok || !estado) return;
  }
  estado.borrador = { diaId, ejercicios: {} };
  estado.abierto = null;
  await guardarBorrador(); // sin datos → elimina el borrador anterior
  dibujar();
  window.scrollTo(0, 0);
}

async function terminarSesion(ev) {
  const boton = ev.currentTarget; // capturar antes del await: después currentTarget es null
  const raiz = estado.raiz;
  const dia = diaActual();
  const entradas = dia.items
    .map((item) => ({ item, e: estado.borrador.ejercicios[item.ejercicioId] }))
    .filter(({ e }) => entradaTieneDatos(e));
  if (!entradas.length) {
    toast('Aún no has registrado nada en esta sesión');
    return;
  }
  const ok = await confirmar(`¿Terminar y guardar la sesión? ${entradas.length} de ${dia.items.length} ejercicios con datos.`, { ok: 'Guardar' });
  if (!ok || !estado) return;

  boton.disabled = true;
  clearTimeout(guardadoPendiente);
  guardadoPendiente = null;
  const sesion = {
    fecha: new Date().toISOString(),
    diaId: dia.id,
    diaNombre: dia.nombre,
    enfoque: dia.enfoque,
    // Copia del rango y la carga de ese día: si después editas la rutina, el historial no cambia.
    ejercicios: entradas.map(({ item, e }) => ({
      ejercicioId: item.ejercicioId,
      nombre: estado.ejercicios.get(item.ejercicioId)?.nombre ?? item.ejercicioId,
      orden: item.orden,
      carga: item.carga,
      repsMin: item.repsMin,
      repsMax: item.repsMax,
      series: e.series.slice(0, item.series).map((s) => ({ kg: aNumero(s.kg), reps: aNumero(s.reps) })),
      rir: aNumero(e.rir),
      notas: e.notas.trim(),
    })),
  };
  try {
    await db.guardar('sesiones', sesion);
    await db.borrarMeta('borrador');
  } catch (error) {
    boton.disabled = false;
    toast(`No se pudo guardar: ${error.message}`);
    return;
  }
  detenerDescanso();
  toast('Sesión guardada ✓');
  // Si mientras se guardaba cambiaste de pestaña, no hay que volver a dibujar Hoy.
  if (!estado || estado.raiz !== raiz || !raiz.isConnected) return;
  estado.borrador = { diaId: dia.id, ejercicios: {} }; // vacío: la limpieza de la vista no reescribe el borrador
  window.dispatchEvent(new HashChangeEvent('hashchange')); // el router vuelve a dibujar Hoy con la sesión nueva
}
