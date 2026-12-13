// views/progreso.js — lista de ejercicios con su avance y detalle por ejercicio (#/progreso/<id>).
import * as db from '../db.js';
import { h, fmtNum, fmtKg, fmtFecha, fmtSeries, chipRecomendacion } from '../ui.js';
import {
  historialEjercicio, resumenEjercicio, pesosPartida, pesoMaximo, tonelaje, recomendacion,
} from '../logic.js';
import { graficoLinea } from '../grafico.js';

export async function render(raiz, params = []) {
  const [dias, ejercicios, sesiones] = await Promise.all([db.cargarDias(), db.cargarEjercicios(), db.cargarSesiones()]);
  const partidas = pesosPartida(dias);
  const lista = ejerciciosUnicos(dias, ejercicios, sesiones);
  const resumenDe = (e) => resumenEjercicio(historialEjercicio(sesiones, e.id), partidas.get(e.id) ?? null);

  const id = params[0];
  if (id === undefined) {
    raiz.replaceChildren(vistaLista(lista, resumenDe));
    return;
  }
  const ej = lista.find((e) => e.id === id);
  if (!ej) {
    raiz.replaceChildren(
      h('a', { class: 'volver', href: '#/progreso' }, '‹ Progreso'),
      h('p', { class: 'vacio' }, 'No se encontró ese ejercicio en la rutina ni en el historial.'),
    );
    return;
  }
  raiz.replaceChildren(vistaDetalle(ej, resumenDe(ej), historialEjercicio(sesiones, id)));
}

/** Primero los de la rutina (día por día), luego los que solo quedan en el historial. */
function ejerciciosUnicos(dias, ejercicios, sesiones) {
  const vistos = new Set();
  const lista = [];
  for (const dia of dias) {
    for (const item of dia.items) {
      if (vistos.has(item.ejercicioId)) continue;
      vistos.add(item.ejercicioId);
      lista.push({ id: item.ejercicioId, nombre: ejercicios.get(item.ejercicioId)?.nombre ?? item.ejercicioId });
    }
  }
  // Del más reciente al más antiguo, para quedarnos con el nombre de la entrada más nueva.
  const recientes = [...sesiones].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  for (const sesion of recientes) {
    for (const entrada of sesion.ejercicios) {
      if (vistos.has(entrada.ejercicioId)) continue;
      vistos.add(entrada.ejercicioId);
      lista.push({ id: entrada.ejercicioId, nombre: entrada.nombre });
    }
  }
  return lista;
}

const fmtSubida = (n) => (n === null ? '—' : `${n > 0 ? '+' : ''}${fmtNum(n)} kg`);
const claseSubida = (n) => (n !== null && n > 0 ? 'positivo' : '');

function estadistica(etiqueta, valor, clase = '') {
  return h('div', { class: 'prog-stat' },
    h('span', { class: 'prog-stat-etiqueta' }, etiqueta),
    h('span', { class: `prog-stat-valor ${clase}`.trim() }, valor));
}

function estadisticas(r) {
  return h('div', { class: 'prog-stats' },
    estadistica('Partida', fmtKg(r.pesoPartida)),
    estadistica('Último', fmtKg(r.ultimo)),
    estadistica('Mejor', fmtKg(r.mejor)),
    estadistica('Subida', fmtSubida(r.subida), claseSubida(r.subida)),
    estadistica('Sesiones', String(r.sesiones)));
}

function vistaLista(lista, resumenDe) {
  return h('div', {},
    h('div', { class: 'cabecera' }, h('h1', {}, 'Progreso'), h('p', { class: 'muted' }, 'Peso máximo por ejercicio · kg agregados')),
    lista.length
      ? lista.map((e) => {
        const r = resumenDe(e);
        return h('article', { class: 'tarjeta' },
          h('a', { class: 'tarjeta-cab', href: `#/progreso/${encodeURIComponent(e.id)}` },
            h('div', { class: 'tarjeta-titulo' }, h('h3', {}, e.nombre)),
            h('div', { class: 'tarjeta-meta' },
              `Partida ${fmtKg(r.pesoPartida)} · Último ${fmtKg(r.ultimo)} · Mejor ${fmtKg(r.mejor)}`),
            h('div', { class: 'tarjeta-pie' },
              h('span', {}, 'Subida ', h('span', { class: `prog-subida ${claseSubida(r.subida)}`.trim() }, fmtSubida(r.subida))),
              h('span', { class: 'muted' }, `${r.sesiones} ${r.sesiones === 1 ? 'sesión' : 'sesiones'}`),
              chipRecomendacion(r.ultimaRecomendacion))));
      })
      : h('p', { class: 'vacio' }, 'Aún no hay ejercicios.'));
}

function vistaDetalle(ej, resumen, historial) {
  const fechaCorta = (iso) => fmtFecha(iso, { hora: false, anio: false });
  const serie = (calcular) => historial
    .map((x) => ({ etiqueta: fechaCorta(x.sesion.fecha), valor: calcular(x.entrada.series) }))
    .filter((p) => p.valor !== null);
  const recientes = [...historial].reverse();

  return h('div', {},
    h('a', { class: 'volver', href: '#/progreso' }, '‹ Progreso'),
    h('div', { class: 'cabecera' }, h('h1', {}, ej.nombre), chipRecomendacion(resumen.ultimaRecomendacion, 'Última: ')),
    estadisticas(resumen),
    h('section', { class: 'tarjeta prog-bloque' },
      h('h2', { class: 'prog-titulo' }, 'Peso máximo por sesión (kg)'),
      graficoLinea(serie(pesoMaximo), { formato: fmtNum })),
    h('section', { class: 'tarjeta prog-bloque' },
      h('h2', { class: 'prog-titulo' }, 'Tonelaje por sesión (kg × reps)'),
      graficoLinea(serie(tonelaje), { formato: fmtNum })),
    h('h2', { class: 'prog-titulo prog-titulo-lista' }, 'Historial'),
    recientes.length
      ? recientes.map(({ sesion, entrada }) => h('article', { class: 'tarjeta prog-sesion' },
        h('div', { class: 'prog-sesion-cab' },
          h('strong', {}, fmtFecha(sesion.fecha)),
          h('span', { class: 'muted' }, sesion.diaNombre)),
        h('div', { class: 'prog-series' }, fmtSeries(entrada.series)),
        h('div', { class: 'tarjeta-pie' },
          chipRecomendacion(recomendacion(entrada.series, entrada.repsMin, entrada.repsMax)),
          entrada.rir != null ? h('span', { class: 'muted' }, `RIR ${entrada.rir}`) : null),
        entrada.notas ? h('p', { class: 'tarjeta-meta' }, entrada.notas) : null))
      : h('p', { class: 'vacio' }, 'Aún no hay sesiones registradas de este ejercicio.'));
}
