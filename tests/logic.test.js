import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REC, aNumero, tonelaje, pesoMaximo, recomendacion, numeroSemana, siguienteDia,
  resumenEjercicio, valoresSugeridos, validarRespaldo, tablaRegistro, aCSV,
} from '../logic.js';

// Fechas locales construidas con partes, para no depender de la zona horaria.
const f = (dia, hora = 10) => new Date(2026, 0, dia, hora).toISOString();

test('tonelaje: caso normal', () => {
  assert.equal(tonelaje([{ kg: 20, reps: 10 }, { kg: 20, reps: 8 }]), 360);
});
test('tonelaje: decimales sin artefactos de punto flotante', () => {
  assert.equal(tonelaje([{ kg: 14.7, reps: 3 }]), 44.1);
  assert.equal(tonelaje([{ kg: 14.7, reps: 10 }, { kg: 14.7, reps: 10 }, { kg: 14.7, reps: 10 }]), 441);
});
test('tonelaje: un campo vacío cuenta 0', () => {
  assert.equal(tonelaje([{ kg: 20, reps: 10 }, { kg: null, reps: 8 }, { kg: 30, reps: null }]), 200);
});
test('tonelaje: todo vacío da null', () => {
  assert.equal(tonelaje([{ kg: null, reps: null }, { kg: null, reps: null }]), null);
  assert.equal(tonelaje([]), null);
});

test('pesoMaximo: devuelve el mayor kg', () => {
  assert.equal(pesoMaximo([{ kg: 10 }, { kg: 14.7 }, { kg: null }]), 14.7);
});
test('pesoMaximo: null si no hay kg', () => {
  assert.equal(pesoMaximo([{ kg: null, reps: 5 }, { kg: null }]), null);
});

test('recomendacion: sube cuando el mínimo llega a repsMax (borde incluido)', () => {
  assert.equal(recomendacion([{ reps: 12 }, { reps: 12 }, { reps: 12 }], 8, 12), REC.SUBE);
  assert.equal(recomendacion([{ reps: 15 }, { reps: 12 }], 8, 12), REC.SUBE);
});
test('recomendacion: repite si alguna serie está bajo repsMin', () => {
  assert.equal(recomendacion([{ reps: 12 }, { reps: 7 }, { reps: 10 }], 8, 12), REC.REPITE);
});
test('recomendacion: mismo si está en rango (mínimo == repsMin incluido)', () => {
  assert.equal(recomendacion([{ reps: 8 }, { reps: 10 }, { reps: 12 }], 8, 12), REC.MISMO);
  assert.equal(recomendacion([{ reps: 11 }, { reps: 11 }], 8, 12), REC.MISMO);
});
test('recomendacion: null si falta reps en alguna serie', () => {
  assert.equal(recomendacion([{ reps: 12 }, { reps: null }], 8, 12), null);
  assert.equal(recomendacion([], 8, 12), null);
});

test('numeroSemana: límites de cada semana', () => {
  const base = f(1);
  assert.equal(numeroSemana(f(1), base), 1);
  assert.equal(numeroSemana(f(7), base), 1); // +6 días
  assert.equal(numeroSemana(f(8), base), 2); // +7
  assert.equal(numeroSemana(f(14), base), 2); // +13
  assert.equal(numeroSemana(f(15), base), 3); // +14
});
test('numeroSemana: horas distintas del mismo día', () => {
  assert.equal(numeroSemana(f(1, 23), f(1, 0)), 1);
  assert.equal(numeroSemana(f(8, 0), f(1, 23)), 2);
});

test('siguienteDia: rota y vuelve al primero', () => {
  const dias = ['a', 'b', 'c'];
  assert.equal(siguienteDia(dias, 'a'), 'b');
  assert.equal(siguienteDia(dias, 'c'), 'a');
  assert.equal(siguienteDia(dias, undefined), 'a');
  assert.equal(siguienteDia(dias, 'zzz'), 'a');
  assert.equal(siguienteDia([], 'a'), null);
});

test('aNumero: coma, punto, vacío e inválido', () => {
  assert.equal(aNumero('14,7'), 14.7);
  assert.equal(aNumero('14.7'), 14.7);
  assert.equal(aNumero(15), 15);
  assert.equal(aNumero(''), null);
  assert.equal(aNumero('  '), null);
  assert.equal(aNumero('abc'), null);
  assert.equal(aNumero(null), null);
});

test('resumenEjercicio: pesos, subida y última recomendación', () => {
  const entrada = (kgs, reps) => ({ repsMin: 8, repsMax: 12, series: kgs.map((kg, i) => ({ kg, reps: reps[i] })) });
  const historial = [
    { entrada: entrada([20, 20], [10, 10]) },
    { entrada: entrada([null, null], [10, 10]) }, // sin kg: no cuenta como sesión
    { entrada: entrada([25, 22.5], [12, 12]) },
  ];
  assert.deepEqual(resumenEjercicio(historial, 20), {
    pesoPartida: 20, ultimo: 25, mejor: 25, subida: 5, sesiones: 2, ultimaRecomendacion: REC.SUBE,
  });
});
test('resumenEjercicio: sin historial', () => {
  assert.deepEqual(resumenEjercicio([], null), {
    pesoPartida: null, ultimo: null, mejor: null, subida: null, sesiones: 0, ultimaRecomendacion: null,
  });
});

test('valoresSugeridos: sin historia usa pesoPartida y el rango', () => {
  const item = { series: 3, repsMin: 8, repsMax: 12, pesoPartida: 20 };
  assert.deepEqual(valoresSugeridos(item, null), Array(3).fill({ kg: 20, reps: '8–12' }));
});
test('valoresSugeridos: con historia repite la última serie si faltan', () => {
  const item = { series: 3, repsMin: 8, repsMax: 12, pesoPartida: 20 };
  const ultima = { series: [{ kg: 25, reps: 10 }, { kg: 27.5, reps: 8 }] };
  assert.deepEqual(valoresSugeridos(item, ultima), [
    { kg: 25, reps: 10 }, { kg: 27.5, reps: 8 }, { kg: 27.5, reps: 8 },
  ]);
});

const respaldoValido = () => ({
  ejercicios: [{ id: 'e1', nombre: 'Press' }],
  dias: [{
    id: 'd1', nombre: 'Día 1', enfoque: 'Empuje',
    items: [{ orden: 1, ejercicioId: 'e1', series: 3, repsMin: 8, repsMax: 10, descansoSeg: 120, pesoPartida: 15 }],
  }],
  sesiones: [{
    id: 1, fecha: f(1), diaId: 'd1', diaNombre: 'Día 1',
    ejercicios: [{ ejercicioId: 'e1', repsMin: 8, repsMax: 10, series: [{ kg: 15, reps: 10 }, { kg: null, reps: null }] }],
  }],
});

test('validarRespaldo: acepta uno válido y rechaza formas inválidas', () => {
  const ok = respaldoValido();
  assert.equal(validarRespaldo(ok), null);
  assert.equal(validarRespaldo({ ...ok, sesiones: undefined }), null); // una rutina sola (sin sesiones) también sirve
  assert.match(validarRespaldo(null), /objeto JSON/);
  assert.match(validarRespaldo({ ...ok, ejercicios: [] }), /ejercicios/);
  assert.match(validarRespaldo({ ...ok, dias: [{ id: 'd1' }] }), /items/);
  assert.match(validarRespaldo({ ...ok, sesiones: [{ fecha: f(1) }] }), /sesiones/);
});

test('validarRespaldo: rechaza items y sesiones dañados antes de borrar los datos actuales', () => {
  const sinDescanso = respaldoValido();
  delete sinDescanso.dias[0].items[0].descansoSeg;
  assert.match(validarRespaldo(sinDescanso), /Día 1/);

  const sinSeries = respaldoValido();
  delete sinSeries.sesiones[0].ejercicios[0].series;
  assert.match(validarRespaldo(sinSeries), /series/);

  const repsTexto = respaldoValido();
  repsTexto.sesiones[0].ejercicios[0].series[0].reps = '10';
  assert.match(validarRespaldo(repsTexto), /series/);

  const fechaMala = respaldoValido();
  fechaMala.sesiones[0].fecha = 'ayer';
  assert.match(validarRespaldo(fechaMala), /fecha/);
});

test('aCSV: el texto que empieza con = + - @ no se interpreta como fórmula en Excel', () => {
  assert.equal(aCSV([['+5 kg la próxima', '-2 reps', '=1+1', '@x', 'normal']]), "﻿'+5 kg la próxima;'-2 reps;'=1+1;'@x;normal\r\n");
  assert.equal(aCSV([[-2.5]]), '﻿-2,5\r\n'); // los números negativos siguen siendo números
});

const sesionEjemplo = () => [
  {
    id: 2, fecha: f(9), diaNombre: 'Día B',
    ejercicios: [{ orden: 1, nombre: 'Press', carga: 'Mancuernas', repsMin: 8, repsMax: 12, series: [{ kg: 12.5, reps: 10 }], notas: 'ok; "bien"' }],
  },
  {
    id: 1, fecha: f(1), diaNombre: 'Día A',
    ejercicios: [{ orden: 1, nombre: 'Sentadilla', carga: 'Barra', repsMin: 8, repsMax: 12, series: [{ kg: 20, reps: 12 }], rir: 2 }],
  },
];

test('tablaRegistro: encabezado, orden cronológico y columna Semana', () => {
  const tabla = tablaRegistro(sesionEjemplo());
  assert.deepEqual(tabla[0].slice(0, 5), ['Semana', 'Fecha', 'Día', 'Orden', 'Ejercicio']);
  assert.ok(tabla[0].includes('S3 reps'));
  assert.ok(!tabla[0].includes('S4 kg'));
  assert.equal(tabla.length, 3);
  assert.equal(tabla[1][4], 'Sentadilla');
  assert.equal(tabla[1][0], 1);
  assert.equal(tabla[2][0], 2); // +8 días
});

test('aCSV: BOM, separador ";", coma decimal y comillas', () => {
  const csv = aCSV(tablaRegistro(sesionEjemplo()));
  assert.ok(csv.startsWith('﻿Semana;Fecha;'));
  assert.ok(csv.includes('12,5'));
  assert.ok(csv.includes('"ok; ""bien"""'));
  assert.ok(csv.endsWith('\r\n'));
  assert.equal(aCSV([['a', 1.5, null]]), '﻿a;1,5;\r\n');
});
