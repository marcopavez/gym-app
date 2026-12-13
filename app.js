// app.js — arranque y router por hash: #/hoy, #/progreso[/id], #/historial[/id], #/rutina
import { inicializar } from './db.js';
import { h } from './ui.js';
import * as hoy from './views/hoy.js';
import * as progreso from './views/progreso.js';
import * as historial from './views/historial.js';
import * as rutina from './views/rutina.js';

const VISTAS = { hoy, progreso, historial, rutina };
const raiz = document.getElementById('vista');
let limpiarVista = null; // la vista activa puede devolver una función a ejecutar al salir de ella
let navegacion = 0;

function mostrarError(error) {
  raiz.replaceChildren(h('div', { class: 'error' },
    h('h2', {}, 'Algo falló'),
    h('p', {}, String(error?.message ?? error)),
    h('button', { class: 'btn', onclick: () => location.reload() }, 'Recargar')));
}

async function enrutar() {
  const [nombre, ...params] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const ruta = VISTAS[nombre] ? nombre : 'hoy';
  const turno = ++navegacion;
  try {
    await limpiarVista?.();
  } catch (e) {
    mostrarError(e);
  }
  limpiarVista = null;
  if (turno !== navegacion) return; // llegó otra navegación mientras se limpiaba
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('activo', a.dataset.ruta === ruta));
  // Cada vista se dibuja en un contenedor propio y solo se muestra si sigue siendo la ruta actual:
  // así una vista lenta que termina tarde no tapa a la que pediste después.
  const contenedor = document.createElement('div');
  try {
    const limpiar = (await VISTAS[ruta].render(contenedor, params)) ?? null;
    if (turno !== navegacion) {
      await limpiar?.();
      return;
    }
    limpiarVista = limpiar;
    raiz.replaceChildren(contenedor);
  } catch (e) {
    if (turno === navegacion) mostrarError(e);
  }
  window.scrollTo(0, 0);
}

async function iniciar() {
  // Pide a Chrome no borrar los datos locales si falta espacio.
  navigator.storage?.persist?.().catch(() => {});
  try {
    await inicializar();
  } catch (e) {
    mostrarError(e);
    return;
  }
  window.addEventListener('hashchange', enrutar);
  if (!location.hash) history.replaceState(null, '', '#/hoy');
  enrutar();
  // Service worker: guarda todos los archivos para funcionar sin conexión.
  navigator.serviceWorker?.register('./sw.js').catch(() => {});
}

iniciar();
