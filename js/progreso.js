/*
 * progreso.js — Récords, medallas, opciones y el reto del día.
 *
 * Todo lo que se recuerda entre sesiones vive en localStorage con claves
 * versionadas (`cs.*.v1`) y SIEMPRE dentro de try/catch: en incógnito, con el
 * almacenamiento lleno o bloqueado, el juego sigue andando igual, sólo que sin
 * memoria. Lo que se lee se valida campo por campo: un dato corrupto o de otra
 * versión se descarta en vez de romper el menú.
 */

const CLAVE_RECORDS  = 'cs.records.v1';
const CLAVE_MEDALLAS = 'cs.medallas.v1';
const CLAVE_OPCIONES = 'cs.opciones.v1';

// Retos diarios que se conservan. Uno por día; los más viejos se botan.
const RETOS_GUARDADOS = 14;

export function leerJSON(clave) {
  try {
    const s = localStorage.getItem(clave);
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

export function guardarJSON(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); return true; }
  catch { return false; }
}

const esObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const esNum = v => typeof v === 'number' && Number.isFinite(v);

/* ------------------------------------------------------------------ */
/* Trazados                                                            */
/* ------------------------------------------------------------------ */

/*
 * Un trazado se identifica con un texto: 'normal' para la bajada de siempre, o
 * la fecha AAAAMMDD para el reto de ese día.
 */
export const NORMAL = 'normal';
export const esReto = id => id !== NORMAL;

// Fecha LOCAL del jugador, no UTC: el reto cambia a medianoche en Chile.
export function fechaHoy(d = new Date()) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

// '20261127' -> '27/11'
export const fechaCorta = f => `${f.slice(6, 8)}/${f.slice(4, 6)}`;

/*
 * Semilla del reto a partir de la fecha. Se mezclan los bits para que dos días
 * seguidos no den trazados parecidos (mulberry32 con semillas consecutivas
 * arranca con secuencias correlacionadas).
 */
export function semillaReto(fecha) {
  let h = (Number(fecha) ^ 0x5CA7E) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/* ------------------------------------------------------------------ */
/* Récords                                                             */
/* ------------------------------------------------------------------ */

/*
 * cs.records.v1 = { normal: Tabla, retos: { AAAAMMDD: Tabla } }
 *   Tabla = { global: Marca, chars: { [charId]: Marca } }
 *   Marca = { tiempo, puntaje, combo, puesto, charTiempo? }
 *
 * En cada campo, cuál valor gana: el tiempo y el puesto, el menor.
 */
const CAMPOS = {
  tiempo:  (a, b) => a < b,
  puntaje: (a, b) => a > b,
  combo:   (a, b) => a > b,
  puesto:  (a, b) => a < b,
};

function limpiarMarca(m) {
  const out = {};
  if (!esObj(m)) return out;
  for (const c of Object.keys(CAMPOS)) if (esNum(m[c]) && m[c] >= 0) out[c] = m[c];
  if (typeof m.charTiempo === 'string') out.charTiempo = m.charTiempo;
  return out;
}

function limpiarTabla(t) {
  const out = { global: {}, chars: {} };
  if (!esObj(t)) return out;
  out.global = limpiarMarca(t.global);
  if (esObj(t.chars)) for (const [id, m] of Object.entries(t.chars)) out.chars[id] = limpiarMarca(m);
  return out;
}

export function leerRecords() {
  const r = leerJSON(CLAVE_RECORDS);
  const out = { normal: limpiarTabla(r?.normal), retos: {} };
  if (esObj(r?.retos)) {
    for (const [f, t] of Object.entries(r.retos)) if (/^\d{8}$/.test(f)) out.retos[f] = limpiarTabla(t);
  }
  return out;
}

// La tabla de un trazado (vacía si nunca se corrió).
export function tablaDe(rec, trazado) {
  if (!esReto(trazado)) return rec.normal;
  return rec.retos[trazado] || (rec.retos[trazado] = { global: {}, chars: {} });
}

function podarRetos(retos) {
  const fechas = Object.keys(retos).sort();
  for (const f of fechas.slice(0, Math.max(0, fechas.length - RETOS_GUARDADOS))) delete retos[f];
}

/*
 * Anota una bajada terminada. Devuelve las marcas que había ANTES (para la
 * comparación en pantalla) y qué campos son récord nuevo: 'global' si es lo
 * mejor de todos tus personajes en este trazado, 'char' si sólo lo es con éste.
 */
export function registrarBajada(trazado, charId, marca) {
  const rec = leerRecords();
  const tabla = tablaDe(rec, trazado);
  const mc = tabla.chars[charId] || (tabla.chars[charId] = {});
  const antesChar = { ...mc };
  const antesGlobal = { ...tabla.global };
  const nuevos = {};

  for (const [campo, gana] of Object.entries(CAMPOS)) {
    const v = marca[campo];
    if (!esNum(v)) continue;
    if (!esNum(mc[campo]) || gana(v, mc[campo])) { mc[campo] = v; nuevos[campo] = 'char'; }
    if (!esNum(tabla.global[campo]) || gana(v, tabla.global[campo])) {
      tabla.global[campo] = v;
      if (campo === 'tiempo') tabla.global.charTiempo = charId;
      nuevos[campo] = 'global';
    }
  }
  podarRetos(rec.retos);
  const guardado = guardarJSON(CLAVE_RECORDS, rec);
  return { antesChar, antesGlobal, nuevos, primera: !esNum(antesChar.tiempo), guardado };
}

/* ------------------------------------------------------------------ */
/* Medallas y objetivos                                                */
/* ------------------------------------------------------------------ */

/*
 * Umbrales de tiempo, calibrados contra la física real: el bot de bots.js
 * manejando al jugador en carrera de tres, en tuck todo el rato, con
 * enfriamiento propio y los seis personajes (trazado normal):
 *
 *   bajada limpia, frenando poco en curva     1:48 – 1:54
 *   bajada limpia, frenando más               1:56 – 2:16
 *   con una caída                             2:01 – 2:18
 *
 * El oro pide una bajada limpia y sin levantar el pie; la plata, una bajada
 * decente; el bronce sale aun con un par de caídas. En el reto del día los
 * mismos pilotos quedan en un rango parecido (1:49 – 2:20), así que se usan
 * los mismos umbrales.
 */
export const MEDALLAS = [
  { id: 'bronce', nombre: 'Bronce', tiempo: 130 },
  { id: 'plata',  nombre: 'Plata',  tiempo: 115 },
  { id: 'oro',    nombre: 'Oro',    tiempo: 105 },
];

// Cuántas medallas da un tiempo: 0 ninguna, 1 bronce, 2 plata, 3 oro.
export function nivelPorTiempo(t) {
  let n = 0;
  for (const m of MEDALLAS) if (t <= m.tiempo) n++;
  return n;
}

/*
 * Objetivos fijos de cada bajada. El combo es x4 y no x8: el x8 pide catorce
 * maniobras encadenadas sin tocar el suelo y, simulando flips en cada rampa,
 * lo máximo que se cobró fue x4. Un objetivo que nadie cumple no motiva.
 */
export const OBJETIVOS = [
  { id: 'limpio', nombre: 'Sin caídas',       cumple: r => r.caidas === 0 },
  { id: 'combo',  nombre: 'Combo x4',         cumple: r => r.multMax >= 4 },
  { id: 'turbos', nombre: 'Todos los turbos', cumple: r => r.turbos >= r.totalTurbos },
];

// Medallas por personaje: 3 de tiempo + 3 objetivos.
export const MEDALLAS_POR_CHAR = MEDALLAS.length + OBJETIVOS.length;

/*
 * cs.medallas.v1 = { normal: { [charId]: Logro }, retos: { AAAAMMDD: Logro } }
 *   Logro = { nivel: 0..3, obj: { limpio: true, ... } }
 *
 * Lo que cuenta para el total son las de la bajada normal, por personaje. El
 * reto del día guarda su mejor logro sólo para mostrarlo.
 */
function limpiarLogro(l) {
  const out = { nivel: 0, obj: {} };
  if (!esObj(l)) return out;
  if (esNum(l.nivel)) out.nivel = Math.max(0, Math.min(MEDALLAS.length, Math.round(l.nivel)));
  if (esObj(l.obj)) for (const o of OBJETIVOS) if (l.obj[o.id] === true) out.obj[o.id] = true;
  return out;
}

export function leerMedallas() {
  const m = leerJSON(CLAVE_MEDALLAS);
  const out = { normal: {}, retos: {} };
  if (esObj(m?.normal)) for (const [id, l] of Object.entries(m.normal)) out.normal[id] = limpiarLogro(l);
  if (esObj(m?.retos)) {
    for (const [f, l] of Object.entries(m.retos)) if (/^\d{8}$/.test(f)) out.retos[f] = limpiarLogro(l);
  }
  return out;
}

export function logroDe(med, trazado, charId) {
  return limpiarLogro(esReto(trazado) ? med.retos[trazado] : med.normal[charId]);
}

export const contarLogro = l => l.nivel + Object.keys(l.obj).length;

/*
 * Anota el resultado de una bajada. Los objetivos se acumulan (basta con
 * cumplirlos una vez) y la medalla de tiempo sólo sube. Devuelve qué es nuevo
 * para destacarlo en pantalla.
 */
export function registrarLogro(trazado, charId, nivel, cumplidos) {
  const med = leerMedallas();
  const antes = logroDe(med, trazado, charId);
  const ahora = { nivel: Math.max(antes.nivel, nivel), obj: { ...antes.obj } };
  const objNuevos = [];
  for (const id of cumplidos) if (!ahora.obj[id]) { ahora.obj[id] = true; objNuevos.push(id); }

  if (esReto(trazado)) {
    med.retos[trazado] = ahora;
    const fechas = Object.keys(med.retos).sort();
    for (const f of fechas.slice(0, Math.max(0, fechas.length - RETOS_GUARDADOS))) delete med.retos[f];
  } else {
    med.normal[charId] = ahora;
  }
  guardarJSON(CLAVE_MEDALLAS, med);
  return { antes, ahora, nivelNuevo: ahora.nivel > antes.nivel, objNuevos };
}

/* ------------------------------------------------------------------ */
/* Opciones                                                            */
/* ------------------------------------------------------------------ */

const OPCIONES_DEF = { fantasma: true, musica: true };

export function leerOpciones() {
  const o = leerJSON(CLAVE_OPCIONES);
  const out = { ...OPCIONES_DEF };
  if (esObj(o)) for (const k of Object.keys(out)) if (typeof o[k] === 'boolean') out[k] = o[k];
  return out;
}

export function guardarOpciones(o) { return guardarJSON(CLAVE_OPCIONES, o); }

/* ------------------------------------------------------------------ */
/* Compartir                                                           */
/* ------------------------------------------------------------------ */

const fmtMult = m => (Number.isInteger(m) ? String(m) : m.toFixed(1));

/*
 * Texto para pegar en un chat:
 *   Cartagena Skate · Reto 27/11 · 1:52.3 · 3º→1º · combo x4.5 🛹
 *   https://...
 * "3º→1º" es la remontada: el peor puesto que tuviste en carrera y el final.
 */
export function textoCompartir({ fecha, tiempo, peorPuesto, puesto, multMax, url }) {
  const puestos = peorPuesto > puesto ? `${peorPuesto}º→${puesto}º` : `${puesto}º`;
  const combo = multMax > 1 ? ` · combo x${fmtMult(multMax)}` : '';
  return `Cartagena Skate · Reto ${fechaCorta(fecha)} · ${tiempo} · ${puestos}${combo} 🛹` +
         (url ? `\n${url}` : '');
}
