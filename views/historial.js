// views/historial.js — lista de sesiones pasadas y edición/borrado de una sesión.
import * as db from '../db.js';
import {
  h, confirmar, toast, fmtFecha, fmtKg, numAInput, chipRecomendacion, campoKg, campoReps, selectorRir,
} from '../ui.js';
import { aNumero, tonelaje, pesoMaximo, recomendacion, ordenarSesiones } from '../logic.js';

export async function render(raiz, params = []) {
  if (params[0] === undefined) await dibujarLista(raiz);
  else await dibujarDetalle(raiz, Number(params[0]));
}

async function dibujarLista(raiz) {
  const sesiones = ordenarSesiones(await db.cargarSesiones()).reverse();
  raiz.replaceChildren(
    h('div', { class: 'cabecera' }, h('h1', {}, 'Historial')),
    sesiones.length
      ? h('div', {}, sesiones.map((s) => h('a', { class: 'tarjeta hist-enlace', href: `#/historial/${s.id}` },
        h('div', { class: 'tarjeta-titulo' }, h('h3', {}, fmtFecha(s.fecha))),
        h('div', { class: 'tarjeta-meta' }, `${s.diaNombre} · ${s.enfoque}`),
        h('div', { class: 'tarjeta-meta' }, `${s.ejercicios.length} ${s.ejercicios.length === 1 ? 'ejercicio' : 'ejercicios'}`))))
      : h('p', { class: 'vacio' }, 'Aún no hay sesiones. Registra la primera en Hoy.'),
  );
}

async function dibujarDetalle(raiz, id) {
  const sesion = Number.isInteger(id) ? await db.obtener('sesiones', id) : undefined;
  const volver = h('a', { class: 'volver', href: '#/historial' }, '‹ Historial');
  if (!sesion) {
    raiz.replaceChildren(volver, h('p', { class: 'vacio' }, 'No se encontró esa sesión.'));
    return;
  }

  // Estado editable como texto (igual que en Hoy); se convierte con aNumero solo al guardar.
  const ejercicios = [...sesion.ejercicios].sort((a, b) => a.orden - b.orden);
  const editable = ejercicios.map((e) => ({
    entrada: e,
    series: e.series.map((s) => ({ kg: numAInput(s.kg), reps: s.reps == null ? '' : String(s.reps) })),
    rir: e.rir == null ? '' : String(e.rir),
    notas: e.notas ?? '',
  }));

  const aSeries = (ed) => ed.series.map((s) => ({ kg: aNumero(s.kg), reps: aNumero(s.reps) }));

  const tarjetas = editable.map((ed) => {
    const { entrada } = ed;
    const resumen = h('div', { class: 'tarjeta-pie hist-resumen' });
    const actualizar = () => {
      const series = aSeries(ed);
      resumen.replaceChildren(
        h('span', {}, `Volumen: ${tonelaje(series) === null ? '—' : fmtKg(tonelaje(series))}`),
        h('span', {}, `Peso máx: ${fmtKg(pesoMaximo(series))}`),
        chipRecomendacion(recomendacion(series, entrada.repsMin, entrada.repsMax)),
      );
    };

    const filas = ed.series.map((s, i) => h('div', { class: 'hist-serie' },
      h('span', { class: 'n-serie' }, i + 1),
      campoKg({ valor: s.kg, etiqueta: `Serie ${i + 1}, kg`, alCambiar: (v) => { s.kg = v; actualizar(); } }),
      campoReps({ valor: s.reps, etiqueta: `Serie ${i + 1}, reps`, alCambiar: (v) => { s.reps = v; actualizar(); } })));

    actualizar();
    return h('article', { class: 'tarjeta abierta' },
      h('div', { class: 'hist-cab' },
        h('h3', {}, entrada.nombre),
        h('div', { class: 'tarjeta-meta' }, `Carga: ${entrada.carga} · ${entrada.repsMin}–${entrada.repsMax} reps`)),
      h('div', { class: 'tarjeta-cuerpo' },
        filas,
        h('label', { class: 'etiqueta' }, 'RIR de la última serie'),
        selectorRir(ed.rir, (v) => { ed.rir = v; }),
        h('label', { class: 'etiqueta' }, 'Notas'),
        h('textarea', { class: 'campo', rows: 2, placeholder: 'Opcional', value: ed.notas, oninput: (ev) => { ed.notas = ev.target.value; } }),
        resumen));
  });

  const guardarCambios = async (ev) => {
    const boton = ev.currentTarget; // capturar antes del await
    boton.disabled = true;
    for (const ed of editable) {
      ed.entrada.series = aSeries(ed);
      ed.entrada.rir = aNumero(ed.rir);
      ed.entrada.notas = ed.notas.trim();
    }
    try {
      await db.guardar('sesiones', sesion);
      toast('Cambios guardados');
    } catch (error) {
      toast(`No se pudo guardar: ${error.message}`);
    }
    boton.disabled = false;
  };

  const borrarSesion = async () => {
    const ok = await confirmar('¿Borrar esta sesión? No se puede deshacer.', { ok: 'Borrar', peligro: true });
    if (!ok) return;
    await db.borrar('sesiones', id);
    toast('Sesión borrada');
    location.hash = '#/historial';
  };

  raiz.replaceChildren(
    volver,
    h('div', { class: 'cabecera' },
      h('h1', {}, fmtFecha(sesion.fecha)),
      h('p', { class: 'muted' }, `${sesion.diaNombre} · ${sesion.enfoque}`)),
    ...tarjetas,
    h('button', { class: 'btn primario grande bloque', onclick: guardarCambios }, 'Guardar cambios'),
    h('button', { class: 'btn peligro grande bloque hist-borrar', onclick: borrarSesion }, 'Borrar sesión'),
  );
}
