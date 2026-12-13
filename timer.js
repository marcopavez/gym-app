// timer.js — temporizador de descanso global, visible arriba en todas las pestañas.
// Guarda la hora de término en vez de contar ticks: si Chrome pausa la página (pantalla apagada),
// al volver el tiempo restante sigue siendo correcto.
import { h, fmtReloj } from './ui.js';

let fin = 0;
let total = 0;
let pausadoMs = null; // ms restantes mientras está en pausa; null = corriendo
let intervalo = null;
let ocultar = null;
let el = null;

const contenedor = () => document.getElementById('descanso');
const restante = () => pausadoMs ?? Math.max(0, fin - Date.now());

function construir(texto) {
  const tiempo = h('div', { class: 'descanso-tiempo' });
  const etiqueta = h('div', { class: 'descanso-etiqueta' }, texto);
  const barra = h('div', { class: 'descanso-barra' });
  const pausa = h('button', { class: 'btn chico', onclick: alternarPausa }, 'Pausa');
  const acciones = h('div', { class: 'descanso-acciones' },
    pausa,
    h('button', { class: 'btn chico', onclick: sumar15 }, '+15 s'),
    h('button', { class: 'btn chico', onclick: detenerDescanso }, 'Saltar'));
  const c = contenedor();
  c.classList.remove('fin');
  c.replaceChildren(h('div', { class: 'descanso-info' }, etiqueta, tiempo), acciones, h('div', { class: 'descanso-progreso' }, barra));
  c.hidden = false;
  el = { tiempo, etiqueta, barra, pausa, acciones };
}

export function iniciarDescanso(segundos, texto) {
  if (!Number.isFinite(segundos) || segundos <= 0) return; // sin descanso definido no hay nada que contar
  clearInterval(intervalo);
  clearTimeout(ocultar);
  total = Math.max(1, segundos) * 1000;
  fin = Date.now() + total;
  pausadoMs = null;
  construir(texto);
  tick();
  intervalo = setInterval(tick, 250);
}

function tick() {
  if (!el) return;
  const ms = restante();
  el.tiempo.textContent = fmtReloj(Math.ceil(ms / 1000));
  el.barra.style.transform = `scaleX(${Math.min(1, ms / total)})`;
  if (ms <= 0 && pausadoMs === null) terminar();
}

function alternarPausa() {
  if (pausadoMs === null) {
    pausadoMs = restante();
    el.pausa.textContent = 'Seguir';
  } else {
    fin = Date.now() + pausadoMs;
    pausadoMs = null;
    el.pausa.textContent = 'Pausa';
  }
  tick();
}

function sumar15() {
  if (pausadoMs === null) fin += 15000;
  else pausadoMs += 15000;
  total += 15000;
  tick();
}

function terminar() {
  clearInterval(intervalo);
  intervalo = null;
  navigator.vibrate?.([400, 200, 400, 200, 400]);
  contenedor().classList.add('fin');
  el.etiqueta.textContent = 'Descanso terminado';
  el.tiempo.textContent = '¡A la serie!';
  el.acciones.replaceChildren(h('button', { class: 'btn chico', onclick: detenerDescanso }, 'Cerrar'));
  ocultar = setTimeout(detenerDescanso, 6000);
}

export function detenerDescanso() {
  clearInterval(intervalo);
  clearTimeout(ocultar);
  intervalo = null;
  el = null;
  const c = contenedor();
  if (c) {
    c.hidden = true;
    c.replaceChildren();
  }
}
