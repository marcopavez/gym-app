// grafico.js — gráfico de línea en SVG a mano. Los colores viven en CSS (.graf-*), no aquí.
const NS = 'http://www.w3.org/2000/svg';
const ANCHO = 320;
const ALTO = 190;
const M = { izq: 44, der: 18, sup: 22, inf: 28 };

function svg(tag, attrs = {}, texto) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (texto !== undefined) el.textContent = texto;
  return el;
}

const formatoPorDefecto = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });

/** Paso "redondo" (1, 2, 5 × 10ⁿ) para dividir el rango en ~3 intervalos. */
function pasoRedondo(rango) {
  const bruto = rango / 3;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / potencia;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * potencia;
}

/** Líneas guía con valores redondos que cubren [min, max]. */
function ticks(min, max) {
  if (min === max) { // un solo valor: da un rango artificial para poder dibujar
    const margen = Math.abs(min) * 0.1 || 1;
    min -= margen;
    max += margen;
  }
  const paso = pasoRedondo(max - min);
  const inicio = Math.floor(min / paso) * paso;
  const lista = [];
  for (let v = inicio; v < max + paso; v += paso) {
    lista.push(Math.round(v * 1e6) / 1e6);
    if (v >= max) break;
  }
  return lista;
}

/** puntos = [{ etiqueta, valor }] → contenedor con el SVG. formato: (n) => texto del valor. */
export function graficoLinea(puntos, { formato = (n) => formatoPorDefecto.format(n) } = {}) {
  const cont = document.createElement('div');
  cont.className = 'graf';
  if (!puntos.length) {
    cont.classList.add('graf-vacio');
    cont.textContent = 'Aún no hay datos';
    return cont;
  }

  const guias = ticks(Math.min(...puntos.map((p) => p.valor)), Math.max(...puntos.map((p) => p.valor)));
  const yMin = guias[0];
  const yMax = guias.at(-1);
  const x0 = M.izq;
  const x1 = ANCHO - M.der;
  const yBase = ALTO - M.inf;
  const yTope = M.sup;
  // Sesiones equiespaciadas (no proporcional al tiempo); un solo punto va al centro.
  const x = (i) => (puntos.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (puntos.length - 1));
  const y = (v) => yBase - ((v - yMin) / (yMax - yMin)) * (yBase - yTope);

  const resumen = `Gráfico de línea: ${puntos.length} ${puntos.length === 1 ? 'sesión' : 'sesiones'}, último valor ${formato(puntos.at(-1).valor)}`;
  const raiz = svg('svg', { viewBox: `0 0 ${ANCHO} ${ALTO}`, class: 'graf-svg', role: 'img', 'aria-label': resumen });

  for (const v of guias) {
    raiz.append(
      svg('line', { class: 'graf-guia', x1: x0, x2: x1, y1: y(v), y2: y(v) }),
      svg('text', { class: 'graf-eje', x: x0 - 6, y: y(v) + 4, 'text-anchor': 'end' }, formato(v)),
    );
  }

  const primera = puntos[0];
  const ultima = puntos.at(-1);
  if (puntos.length === 1) {
    raiz.append(svg('text', { class: 'graf-eje', x: x(0), y: ALTO - 8, 'text-anchor': 'middle' }, primera.etiqueta));
  } else {
    raiz.append(
      svg('text', { class: 'graf-eje', x: x0, y: ALTO - 8, 'text-anchor': 'start' }, primera.etiqueta),
      svg('text', { class: 'graf-eje', x: x1, y: ALTO - 8, 'text-anchor': 'end' }, ultima.etiqueta),
    );
    raiz.append(svg('polyline', { class: 'graf-linea', points: puntos.map((p, i) => `${x(i)},${y(p.valor)}`).join(' ') }));
  }

  puntos.forEach((p, i) => {
    const esUltimo = i === puntos.length - 1;
    raiz.append(svg('circle', { class: esUltimo ? 'graf-punto graf-ultimo' : 'graf-punto', cx: x(i), cy: y(p.valor), r: esUltimo ? 5 : 3.5 }));
  });

  // Valor del último punto, encima y alineado al borde derecho para que no se salga del viewBox.
  const lx = x(puntos.length - 1);
  raiz.append(svg('text', {
    class: 'graf-valor', x: puntos.length === 1 ? lx : Math.min(lx + 8, ANCHO - 2), y: y(ultima.valor) - 11,
    'text-anchor': puntos.length === 1 ? 'middle' : 'end',
  }, formato(ultima.valor)));

  cont.append(raiz);
  return cont;
}
