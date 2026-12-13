// ui.js — utilidades de interfaz compartidas por las vistas.
import { colorRecomendacion } from './logic.js';

/** Crea un elemento: h('button', { class: 'btn', onclick: fn }, 'Texto'). */
export function h(tag, props = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [clave, valor] of Object.entries(props ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave === 'class') el.className = valor;
    else if (clave === 'value') el.value = valor;
    else if (clave.startsWith('on') && typeof valor === 'function') el.addEventListener(clave.slice(2), valor);
    else el.setAttribute(clave, valor === true ? '' : valor);
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : String(hijo));
  }
  return el;
}

const formatoNumero = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });
export const fmtNum = (n) => (n === null || n === undefined ? '—' : formatoNumero.format(n));
export const fmtKg = (n) => (n === null || n === undefined ? '—' : `${formatoNumero.format(n)} kg`);
/** Número para un campo editable: coma decimal y sin separador de miles. */
export const numAInput = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
export const fmtReloj = (seg) => `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;

export function fmtFecha(iso, { hora = true, anio = true } = {}) {
  const d = new Date(iso);
  const fecha = d.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short', ...(anio ? { year: 'numeric' } : {}) });
  return hora ? `${fecha} · ${d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}` : fecha;
}

/** Texto de series: "15×10 · 15×9 · 15×8". */
export function fmtSeries(series) {
  return series.map((s) => `${s.kg == null ? '–' : fmtNum(s.kg)}×${s.reps ?? '–'}`).join(' · ');
}

export function chipRecomendacion(rec, prefijo = '') {
  if (!rec) return null;
  return h('span', { class: `chip ${colorRecomendacion(rec)}` }, prefijo + rec);
}

/** Etiqueta de "cambio": destaca NUEVO y CAMBIO. */
export function badgeCambio(cambio) {
  if (!cambio) return null;
  const tipo = /^\s*NUEVO/i.test(cambio) ? 'nuevo' : /^\s*CAMBIO/i.test(cambio) ? 'cambio' : 'normal';
  return h('span', { class: `badge badge-${tipo}` }, cambio);
}

/** Deja solo dígitos y un separador decimal (coma o punto). */
export function limpiarDecimal(valor) {
  const s = valor.replace(/[^\d.,]/g, '');
  const i = s.search(/[.,]/);
  return i === -1 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/[.,]/g, '');
}

export function campoKg({ valor = '', placeholder = 'kg', etiqueta, alCambiar }) {
  return h('input', {
    class: 'campo', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next',
    'aria-label': etiqueta, placeholder, value: valor,
    oninput: (e) => {
      const limpio = limpiarDecimal(e.target.value);
      if (limpio !== e.target.value) e.target.value = limpio;
      alCambiar(limpio);
    },
  });
}

export function campoReps({ valor = '', placeholder = 'reps', etiqueta, alCambiar }) {
  return h('input', {
    class: 'campo', type: 'text', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'next',
    maxlength: 3, 'aria-label': etiqueta, placeholder, value: valor,
    oninput: (e) => {
      const limpio = e.target.value.replace(/\D/g, '');
      if (limpio !== e.target.value) e.target.value = limpio;
      alCambiar(limpio);
    },
  });
}

/** Botones 0–5 para el RIR de la última serie. Tocar el activo lo desmarca. valor: '' o '0'…'5'. */
export function selectorRir(valor, alCambiar) {
  let actual = valor;
  const botones = [0, 1, 2, 3, 4, 5].map((n) => h('button', {
    type: 'button', class: 'seg',
    onclick: () => { actual = actual === String(n) ? '' : String(n); pintar(); alCambiar(actual); },
  }, String(n)));
  const pintar = () => botones.forEach((b, n) => {
    const activo = actual === String(n);
    b.classList.toggle('activo', activo);
    b.setAttribute('aria-pressed', String(activo));
  });
  pintar();
  return h('div', { class: 'seg-grupo', role: 'group', 'aria-label': 'RIR de la última serie' }, botones);
}

/** Abre un <dialog> modal; se elimina del DOM al cerrarse. */
export function dialogo(contenido, { completo = false } = {}) {
  const dlg = h('dialog', { class: completo ? 'dlg completo' : 'dlg' }, contenido);
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
  return dlg;
}

/** Confirmación propia (no window.confirm) → Promise<boolean>. */
export function confirmar(mensaje, { ok = 'Aceptar', cancelar = 'Cancelar', peligro = false } = {}) {
  return new Promise((resolve) => {
    let aceptado = false;
    const dlg = dialogo([
      h('p', { class: 'dlg-msg' }, mensaje),
      h('div', { class: 'dlg-acciones' },
        h('button', { class: 'btn', onclick: () => dlg.close() }, cancelar),
        h('button', { class: peligro ? 'btn peligro-lleno' : 'btn primario', onclick: () => { aceptado = true; dlg.close(); } }, ok)),
    ]);
    dlg.addEventListener('close', () => resolve(aceptado));
  });
}

let temporizadorToast = null;
export function toast(mensaje) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, mensaje);
  document.body.append(el);
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => el.remove(), 2600);
}

export function descargar(nombreArchivo, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = h('a', { href: url, download: nombreArchivo });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
