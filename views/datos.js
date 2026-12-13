// views/datos.js — sección "Datos" de la pestaña Rutina: respaldo JSON y exportación CSV.
import * as db from '../db.js';
import { h, confirmar, toast, descargar } from '../ui.js';
import { validarRespaldo, tablaRegistro, aCSV } from '../logic.js';

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function exportarJSON() {
  const datos = await db.exportarTodo();
  descargar(`gym-respaldo-${hoyISO()}.json`, JSON.stringify(datos, null, 2), 'application/json');
  toast(`Respaldo exportado (${datos.sesiones.length} sesiones)`);
}

async function exportarCSV() {
  const sesiones = await db.cargarSesiones();
  if (!sesiones.length) {
    toast('Aún no hay sesiones para exportar');
    return;
  }
  descargar(`gym-registro-${hoyISO()}.csv`, aCSV(tablaRegistro(sesiones)), 'text/csv;charset=utf-8');
  toast('CSV exportado');
}

async function importarJSON(archivo) {
  let datos;
  try {
    datos = JSON.parse(await archivo.text());
  } catch {
    toast('El archivo no es un JSON válido');
    return;
  }
  const error = validarRespaldo(datos);
  if (error) {
    toast(`Respaldo no válido: ${error}`);
    return;
  }
  const nSesiones = datos.sesiones?.length ?? 0;
  const ok = await confirmar(
    `Esto reemplaza TODO lo que hay en la app (rutina, historial y borrador) por el respaldo: ${datos.dias.length} días, ${datos.ejercicios.length} ejercicios y ${nSesiones} sesiones. ¿Continuar?`,
    { ok: 'Reemplazar todo', peligro: true },
  );
  if (!ok) return;
  try {
    await db.reemplazarTodo(datos);
  } catch (e) {
    toast(`No se pudo importar: ${e.message}`);
    return;
  }
  toast('Respaldo importado ✓');
  location.hash = '#/hoy';
}

/** Devuelve la sección lista para insertar en la vista Rutina. */
export function seccionDatos() {
  const selector = h('input', {
    type: 'file', accept: 'application/json,.json', class: 'oculto',
    onchange: async (e) => {
      const archivo = e.target.files?.[0];
      e.target.value = ''; // permite volver a elegir el mismo archivo
      if (archivo) await importarJSON(archivo);
    },
  });
  const bloque = (titulo, texto, boton) => h('div', { class: 'tarjeta datos-bloque' },
    h('h3', {}, titulo), h('p', { class: 'muted chico' }, texto), boton);

  return h('div', { class: 'datos' },
    bloque('Exportar respaldo', 'Descarga un JSON con todo: rutina, guía e historial. Hazlo seguido: los datos viven solo en este teléfono.',
      h('button', { class: 'btn primario bloque', onclick: exportarJSON }, 'Exportar respaldo JSON')),
    bloque('Importar respaldo', 'Reemplaza todos los datos de la app por los de un respaldo JSON.',
      h('button', { class: 'btn peligro bloque', onclick: () => selector.click() }, 'Importar respaldo JSON')),
    bloque('Exportar registro CSV', 'Una fila por ejercicio y sesión, con las columnas de tu Excel (separador ";" para Excel en español).',
      h('button', { class: 'btn bloque', onclick: exportarCSV }, 'Exportar CSV')),
    selector,
  );
}
