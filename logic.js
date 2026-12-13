// logic.js — cálculos puros (sin DOM ni IndexedDB). Replica las fórmulas del Excel.
// Se prueba con: node --test tests/

export const REC = Object.freeze({
  SUBE: 'Sube peso',
  REPITE: 'Repite o baja peso',
  MISMO: 'Mismo peso, suma reps',
});

const COLOR_REC = { [REC.SUBE]: 'verde', [REC.REPITE]: 'rojo', [REC.MISMO]: 'amarillo' };
export const colorRecomendacion = (rec) => COLOR_REC[rec] ?? '';

// Evita artefactos de punto flotante (14.7 * 3 = 44.099999…).
const redondear = (n) => Math.round(n * 100) / 100;

/** Convierte lo escrito por el usuario ("14,7", "14.7", 15) a número; null si está vacío o no es válido. */
export function aNumero(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  const texto = String(valor).trim().replace(',', '.');
  if (texto === '') return null;
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

/** Tonelaje = Σ kg × reps. Como el Excel: null si ninguna serie tiene datos; un campo vacío cuenta como 0. */
export function tonelaje(series) {
  if (!series.some((s) => s.kg != null || s.reps != null)) return null;
  return redondear(series.reduce((total, s) => total + (s.kg ?? 0) * (s.reps ?? 0), 0));
}

/** Mayor kg entre las series; null si ninguna tiene kg. */
export function pesoMaximo(series) {
  const kgs = series.map((s) => s.kg).filter((kg) => kg != null);
  return kgs.length ? Math.max(...kgs) : null;
}

/** Recomendación para la próxima vez; null si alguna serie no tiene reps. */
export function recomendacion(series, repsMin, repsMax) {
  if (!series.length || series.some((s) => s.reps == null)) return null;
  const minReps = Math.min(...series.map((s) => s.reps));
  if (minReps >= repsMax) return REC.SUBE;
  if (minReps < repsMin) return REC.REPITE;
  return REC.MISMO;
}

// Días calendario locales desde epoch: compara fechas sin que influyan la hora ni el cambio de horario.
function diaLocal(fecha) {
  const d = new Date(fecha);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

/** Semana 1 = los 7 días que empiezan el día de la primera sesión registrada. */
export function numeroSemana(fecha, primeraFecha) {
  return Math.floor((diaLocal(fecha) - diaLocal(primeraFecha)) / 7) + 1;
}

/** Sesiones de la más antigua a la más reciente. */
export function ordenarSesiones(sesiones) {
  return [...sesiones].sort((a, b) => new Date(a.fecha) - new Date(b.fecha) || (a.id ?? 0) - (b.id ?? 0));
}

/** Día siguiente al último entrenado (después del último vuelve al primero). */
export function siguienteDia(idsDias, ultimoDiaId) {
  if (!idsDias.length) return null;
  const i = idsDias.indexOf(ultimoDiaId);
  return i === -1 ? idsDias[0] : idsDias[(i + 1) % idsDias.length];
}

/** Todas las entradas de un ejercicio (sin importar el día), de la más antigua a la más reciente. */
export function historialEjercicio(sesiones, ejercicioId) {
  const out = [];
  for (const sesion of ordenarSesiones(sesiones)) {
    for (const entrada of sesion.ejercicios) {
      if (entrada.ejercicioId === ejercicioId) out.push({ sesion, entrada });
    }
  }
  return out;
}

/** Peso de partida de cada ejercicio: el del primer día en que aparece (igual que el Excel). */
export function pesosPartida(dias) {
  const mapa = new Map();
  for (const dia of dias) {
    for (const item of dia.items) {
      if (!mapa.has(item.ejercicioId)) mapa.set(item.ejercicioId, item.pesoPartida ?? null);
    }
  }
  return mapa;
}

/** Fila de la pestaña Progreso. Solo cuentan las sesiones con algún kg anotado (como el Excel). */
export function resumenEjercicio(historial, pesoPartida) {
  const pesos = historial.map((h) => pesoMaximo(h.entrada.series)).filter((p) => p != null);
  const recs = historial
    .map((h) => recomendacion(h.entrada.series, h.entrada.repsMin, h.entrada.repsMax))
    .filter(Boolean);
  const ultimo = pesos.length ? pesos[pesos.length - 1] : null;
  const partida = pesoPartida ?? null;
  return {
    pesoPartida: partida,
    ultimo,
    mejor: pesos.length ? Math.max(...pesos) : null,
    subida: ultimo != null && partida != null ? redondear(ultimo - partida) : null,
    sesiones: pesos.length,
    ultimaRecomendacion: recs.length ? recs[recs.length - 1] : null,
  };
}

/**
 * Valores sugeridos (placeholder) por serie: lo de la última vez en ese ejercicio;
 * si nunca se ha hecho, kg = pesoPartida y reps = el rango.
 */
export function valoresSugeridos(item, ultimaEntrada) {
  const rango = `${item.repsMin}–${item.repsMax}`;
  const previas = ultimaEntrada?.series ?? [];
  return Array.from({ length: item.series }, (_, i) => {
    const previa = previas[i] ?? previas[previas.length - 1];
    return { kg: previa?.kg ?? item.pesoPartida ?? null, reps: previa?.reps ?? rango };
  });
}

const esNum = (v) => typeof v === 'number' && Number.isFinite(v);
const esNumONulo = (v) => v === null || esNum(v);

/**
 * ¿El respaldo trae todo lo que las pantallas leen? Devuelve un mensaje de error o null.
 * Se valida a fondo porque importar borra los datos actuales: un archivo dañado no debe llegar a reemplazarlos.
 */
export function validarRespaldo(datos) {
  if (!datos || typeof datos !== 'object') return 'El archivo no contiene un objeto JSON.';
  if (!Array.isArray(datos.ejercicios) || !datos.ejercicios.length) return 'Falta la lista "ejercicios".';
  if (!Array.isArray(datos.dias) || !datos.dias.length) return 'Falta la lista "dias".';
  if (datos.ejercicios.some((e) => !e || typeof e.id !== 'string' || typeof e.nombre !== 'string')) return 'Hay ejercicios sin "id" o sin "nombre".';
  for (const d of datos.dias) {
    if (!d || typeof d.id !== 'string' || typeof d.nombre !== 'string' || typeof d.enfoque !== 'string' || !Array.isArray(d.items)) {
      return 'Hay días sin "id", "nombre", "enfoque" o "items".';
    }
    const itemMalo = d.items.some((it) => !it || typeof it.ejercicioId !== 'string'
      || !Number.isInteger(it.series) || it.series < 1 || !esNum(it.repsMin) || !esNum(it.repsMax)
      || !esNum(it.descansoSeg) || !esNumONulo(it.pesoPartida ?? null));
    if (itemMalo) return `El ${d.nombre} tiene ejercicios con datos incompletos (series, reps o descanso).`;
  }
  if (datos.sesiones != null && !Array.isArray(datos.sesiones)) return '"sesiones" debe ser una lista.';
  for (const s of datos.sesiones ?? []) {
    if (!s || Number.isNaN(new Date(s.fecha).getTime()) || !Array.isArray(s.ejercicios)) return 'Hay sesiones sin fecha válida o sin ejercicios.';
    const entradaMala = s.ejercicios.some((e) => !e || typeof e.ejercicioId !== 'string' || !Array.isArray(e.series)
      || !esNum(e.repsMin) || !esNum(e.repsMax)
      || e.series.some((x) => !x || !esNumONulo(x.kg ?? null) || !esNumONulo(x.reps ?? null)));
    if (entradaMala) return 'Hay sesiones con series incompletas o dañadas.';
  }
  return null;
}

const dosDigitos = (n) => String(n).padStart(2, '0');

/** Fecha local en formato que Excel reconoce en cualquier idioma: aaaa-mm-dd hh:mm. */
export function fechaCSV(fecha) {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())} ${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}`;
}

/** Tabla del registro (encabezado + filas) en orden cronológico. S4, S5… solo si alguna sesión las tiene. */
export function tablaRegistro(sesiones) {
  const orden = ordenarSesiones(sesiones);
  const maxSeries = Math.max(3, ...orden.flatMap((s) => s.ejercicios.map((e) => e.series.length)));
  const colsSeries = [];
  for (let i = 1; i <= maxSeries; i++) colsSeries.push(`S${i} kg`, `S${i} reps`);
  const encabezado = ['Semana', 'Fecha', 'Día', 'Orden', 'Ejercicio', 'Carga', 'Reps mín', 'Reps máx',
    ...colsSeries, 'RIR', 'Volumen', 'Peso máx', 'Recomendación', 'Notas'];
  const filas = [];
  const primera = orden[0]?.fecha;
  for (const sesion of orden) {
    const entradas = [...sesion.ejercicios].sort((a, b) => a.orden - b.orden);
    for (const e of entradas) {
      const valoresSeries = [];
      for (let i = 0; i < maxSeries; i++) valoresSeries.push(e.series[i]?.kg ?? null, e.series[i]?.reps ?? null);
      filas.push([
        numeroSemana(sesion.fecha, primera), fechaCSV(sesion.fecha), sesion.diaNombre, e.orden, e.nombre,
        e.carga, e.repsMin, e.repsMax, ...valoresSeries, e.rir ?? null, tonelaje(e.series),
        pesoMaximo(e.series), recomendacion(e.series, e.repsMin, e.repsMax), e.notas ?? '',
      ]);
    }
  }
  return [encabezado, ...filas];
}

/** CSV para Excel en español: separador ";", coma decimal y BOM UTF-8 (para que lea bien los acentos). */
export function aCSV(tabla, separador = ';') {
  const celda = (v) => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return String(v).replace('.', ',');
    // Excel interpreta como fórmula el texto que empieza con = + - @ (p. ej. la nota "+5 kg la próxima").
    const texto = /^[=+\-@]/.test(String(v)) ? `'${v}` : String(v);
    return /[";\r\n]/.test(texto) || texto.includes(separador) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  return '﻿' + tabla.map((fila) => fila.map(celda).join(separador)).join('\r\n') + '\r\n';
}
