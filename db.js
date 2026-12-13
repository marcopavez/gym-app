// db.js — capa mínima sobre IndexedDB. Todo el acceso a datos pasa por aquí.
const NOMBRE_BD = 'gymlog';
const VERSION_BD = 1;
const STORES = ['ejercicios', 'dias', 'sesiones', 'meta'];

let conexion = null;

function abrir() {
  conexion ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE_BD, VERSION_BD);
    req.onupgradeneeded = () => {
      const bd = req.result;
      bd.createObjectStore('ejercicios', { keyPath: 'id' });
      bd.createObjectStore('dias', { keyPath: 'id' });
      bd.createObjectStore('sesiones', { keyPath: 'id', autoIncrement: true });
      bd.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return conexion;
}

// Resuelve cuando la transacción se confirma (no antes), para que "guardado" signifique guardado en disco.
async function transaccion(stores, modo, trabajo) {
  const bd = await abrir();
  return new Promise((resolve, reject) => {
    const tx = bd.transaction(stores, modo);
    const resultado = trabajo(tx);
    tx.oncomplete = () => resolve(resultado instanceof IDBRequest ? resultado.result : resultado);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transacción abortada'));
  });
}

export const obtener = (store, clave) => transaccion(store, 'readonly', (tx) => tx.objectStore(store).get(clave));
export const obtenerTodos = (store) => transaccion(store, 'readonly', (tx) => tx.objectStore(store).getAll());
export const guardar = (store, valor) => transaccion(store, 'readwrite', (tx) => tx.objectStore(store).put(valor));
export const borrar = (store, clave) => transaccion(store, 'readwrite', (tx) => tx.objectStore(store).delete(clave));

/** Guarda varios registros [store, valor] en una sola transacción: o se guardan todos o ninguno. */
export function guardarVarios(registros) {
  const stores = [...new Set(registros.map(([store]) => store))];
  return transaccion(stores, 'readwrite', (tx) => {
    for (const [store, valor] of registros) tx.objectStore(store).put(valor);
  });
}

export const leerMeta =async (clave) => (await obtener('meta', clave))?.valor;
export const escribirMeta = (clave, valor) => guardar('meta', { key: clave, valor });
export const borrarMeta = (clave) => borrar('meta', clave);

export async function cargarDias() {
  const dias = await obtenerTodos('dias');
  return dias.sort((a, b) => a.id.localeCompare(b.id, 'es', { numeric: true }));
}

export async function cargarEjercicios() {
  return new Map((await obtenerTodos('ejercicios')).map((e) => [e.id, e]));
}

export const cargarSesiones = () => obtenerTodos('sesiones');

/** Reemplaza toda la base (primer arranque o importar respaldo) en una sola transacción. */
export function reemplazarTodo({ ejercicios, dias, sesiones = [], guia = [], nota = '' }) {
  return transaccion(STORES, 'readwrite', (tx) => {
    for (const store of STORES) tx.objectStore(store).clear();
    for (const e of ejercicios) tx.objectStore('ejercicios').put(e);
    for (const d of dias) tx.objectStore('dias').put(d);
    for (const s of sesiones) tx.objectStore('sesiones').put(s);
    const meta = tx.objectStore('meta');
    meta.put({ key: 'guia', valor: guia });
    meta.put({ key: 'nota', valor: nota });
    meta.put({ key: 'iniciada', valor: true });
  });
}

/** Respaldo completo: misma estructura que rutina.json + "sesiones". */
export async function exportarTodo() {
  const [ejercicios, dias, sesiones, guia, nota] = await Promise.all([
    obtenerTodos('ejercicios'), cargarDias(), obtenerTodos('sesiones'), leerMeta('guia'), leerMeta('nota'),
  ]);
  return { app: 'gymlog', version: 1, exportado: new Date().toISOString(), nota: nota ?? '', ejercicios, dias, guia: guia ?? [], sesiones };
}

/** En el primer arranque copia rutina.json a la base local; después la rutina vive aquí. */
export async function inicializar() {
  if (await leerMeta('iniciada')) return;
  const resp = await fetch('./rutina.json');
  if (!resp.ok) throw new Error(`No se pudo leer rutina.json (${resp.status})`);
  await reemplazarTodo(await resp.json());
}
