/*
 * fantasma.js — Graba tu bajada y la reproduce como un corredor translúcido.
 *
 * GRABACIÓN. Una muestra cada 12 pasos de física, o sea 10 por segundo: entre
 * muestra y muestra se interpola, y a 0,1 s ni un kickflip se ve a saltos. Cada
 * muestra son 14 bytes cuantizados:
 *
 *   avance desde la muestra anterior  uint16  cm      (tope 28 m/s = 280 cm)
 *   posición lateral (playerX)        int16   ×1000
 *   altura en el aire                 uint16  cm
 *   giro acumulado                    int16   grados
 *   giro de la tabla (flip)           int16   grados
 *   inclinación                       int8    ×60
 *   flexión (crouch)                  uint8   ×255
 *   estados (grind, caída, aire…)     uint8   bits
 *   altura de la baranda              uint8   cm
 *
 * El avance va en diferencias sobre la posición YA cuantizada, así que el
 * redondeo no se acumula. Una bajada de 2 min son 1.200 muestras = 16,8 KB,
 * unos 22 KB en base64 dentro de localStorage.
 *
 * REPRODUCCIÓN. El fantasma no corre física: se lee la muestra del instante
 * de carrera del jugador. Para la diferencia en vivo se busca a qué hora pasó
 * el fantasma por el metro donde va el jugador (las posiciones sólo crecen,
 * así que es una búsqueda binaria).
 */

import { leerJSON, guardarJSON, esReto } from './progreso.js';

const TICKS_POR_MUESTRA = 12;
const DT_MUESTRA = TICKS_POR_MUESTRA / 120;
const BYTES = 14;
const MAX_MUESTRAS = 6000;            // 10 minutos; más que eso no se guarda
const VERSION = 1;
const CLAVE = 'cs.fantasma.v1.';      // + 'normal' | 'reto'

const VEL_MAX = 28;                   // m/s, el tope duro de player.js

const F_GRIND = 1, F_CAIDA = 2, F_AIRE = 4, F_EMPUJA = 8;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ------------------------------------------------------------------ */

export class Grabadora {
  constructor() {
    this.bytes = new Uint8Array(MAX_MUESTRAS * BYTES);
    this.vista = new DataView(this.bytes.buffer);
    this.reset(null);
  }

  // Arranca una grabación nueva con el estado inicial del jugador.
  reset(p) {
    this.n = 0;
    this.ticks = 0;
    this.posQ = 0;
    this.tiempo = 0;
    this.cerrada = false;
    this.desborde = false;
    if (p) this.escribir(p);
  }

  // Llamar después de CADA paso de física del jugador.
  tomar(p) {
    if (this.cerrada) return;
    this.ticks++;
    if (p.finished) {
      // La última muestra cae justo en la meta, aunque no toque por calendario.
      this.escribir(p);
      this.tiempo = p.time;
      this.cerrada = true;
    } else if (this.ticks % TICKS_POR_MUESTRA === 0) {
      this.escribir(p);
    }
  }

  get completa() { return this.cerrada && !this.desborde && this.n > 1; }

  escribir(p) {
    if (this.n >= MAX_MUESTRAS) { this.desborde = true; this.cerrada = true; return; }
    const v = this.vista, o = this.n * BYTES;
    const d = clamp(Math.round(p.position * 100) - this.posQ, 0, 65535);
    this.posQ += d;
    v.setUint16(o, d, true);
    v.setInt16(o + 2, clamp(Math.round(p.playerX * 1000), -32768, 32767), true);
    v.setUint16(o + 4, clamp(Math.round(p.airY * 100), 0, 65535), true);
    v.setInt16(o + 6, clamp(Math.round(p.spin), -32768, 32767), true);
    v.setInt16(o + 8, clamp(Math.round(p.flip), -32768, 32767), true);
    v.setInt8(o + 10, clamp(Math.round((p.lean + p.driftAngle * 0.7) * 60), -127, 127));
    v.setUint8(o + 11, clamp(Math.round(p.crouch * 255), 0, 255));
    v.setUint8(o + 12, (p.grinding ? F_GRIND : 0) | (p.bailing ? F_CAIDA : 0) |
                       (p.airborne ? F_AIRE : 0) | (p.pushing ? F_EMPUJA : 0));
    v.setUint8(o + 13, clamp(Math.round((p.grindY || 0) * 100), 0, 255));
    this.n++;
  }

  // Objeto listo para JSON.stringify.
  serializar(meta) {
    return {
      v: VERSION, ...meta,
      tiempo: +this.tiempo.toFixed(4), n: this.n,
      datos: aBase64(this.bytes.subarray(0, this.n * BYTES)),
    };
  }
}

/* ------------------------------------------------------------------ */

export class Fantasma {
  /*
   * Reconstruye un fantasma desde lo guardado. Cualquier cosa rara —versión
   * distinta, largo que no cuadra, base64 roto— devuelve null: mejor sin
   * fantasma que un fantasma que atraviesa la pista.
   */
  static desde(o) {
    try {
      if (!o || o.v !== VERSION || typeof o.datos !== 'string') return null;
      const n = o.n;
      if (!Number.isInteger(n) || n < 2 || n > MAX_MUESTRAS) return null;
      if (!(o.tiempo > 0)) return null;
      const bytes = deBase64(o.datos);
      if (bytes.length !== n * BYTES) return null;
      return new Fantasma(bytes, n, o);
    } catch { return null; }
  }

  constructor(bytes, n, meta) {
    this.n = n;
    this.tiempo = meta.tiempo;
    this.charId = meta.charId;
    this.trazado = meta.trazado;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.pos = new Float32Array(n);
    this.x = new Float32Array(n);
    this.aire = new Float32Array(n);
    this.giro = new Float32Array(n);
    this.flip = new Float32Array(n);
    this.incl = new Float32Array(n);
    this.flex = new Float32Array(n);
    this.flags = new Uint8Array(n);
    this.barra = new Float32Array(n);
    let q = 0;
    for (let i = 0; i < n; i++) {
      const o = i * BYTES;
      q += v.getUint16(o, true);
      this.pos[i]   = q / 100;
      this.x[i]     = v.getInt16(o + 2, true) / 1000;
      this.aire[i]  = v.getUint16(o + 4, true) / 100;
      this.giro[i]  = v.getInt16(o + 6, true);
      this.flip[i]  = v.getInt16(o + 8, true);
      this.incl[i]  = v.getInt8(o + 10) / 60;
      this.flex[i]  = v.getUint8(o + 11) / 255;
      this.flags[i] = v.getUint8(o + 12);
      this.barra[i] = v.getUint8(o + 13) / 100;
    }
    // Un solo objeto de estado reutilizado: se pide en cada cuadro.
    this.est = {
      position: 0, playerX: 0, airY: 0, grindY: 0, lean: 0, spin: 0, flip: 0,
      crouch: 0, grinding: false, bailing: false, airborne: false, pushing: false,
      speedRatio: 0, shake: 0, gameTime: 0,
    };
  }

  // Instante de la muestra i: cada 0,1 s, salvo la última, que es la meta.
  tiempoDe(i) { return i >= this.n - 1 ? this.tiempo : i * DT_MUESTRA; }

  // Estado del fantasma a `t` segundos de la largada, con el formato de estadoDe().
  estadoEn(t) {
    const n = this.n;
    let i0 = clamp(Math.floor(t / DT_MUESTRA), 0, n - 2);
    const t0 = this.tiempoDe(i0), t1 = this.tiempoDe(i0 + 1);
    const f = t1 > t0 ? clamp((t - t0) / (t1 - t0), 0, 1) : 1;
    const i1 = i0 + 1;
    const l = (a) => a[i0] + (a[i1] - a[i0]) * f;
    const fl = this.flags[f < 0.5 ? i0 : i1];
    const e = this.est;
    e.position = l(this.pos);
    e.playerX  = l(this.x);
    e.airY     = l(this.aire);
    e.spin     = l(this.giro);
    e.flip     = l(this.flip);
    e.lean     = l(this.incl);
    e.crouch   = l(this.flex);
    e.grindY   = this.barra[f < 0.5 ? i0 : i1];
    e.grinding = !!(fl & F_GRIND);
    e.bailing  = !!(fl & F_CAIDA);
    e.airborne = !!(fl & F_AIRE);
    e.pushing  = !!(fl & F_EMPUJA);
    e.speedRatio = t1 > t0 ? clamp((this.pos[i1] - this.pos[i0]) / (t1 - t0) / VEL_MAX, 0, 1) : 0;
    e.gameTime = t;
    return e;
  }

  /*
   * A qué hora pasó el fantasma por el metro `pos`. Si `pos` está más allá de
   * donde llegó, devuelve su tiempo de meta.
   */
  tiempoEnPosicion(pos) {
    const P = this.pos, n = this.n;
    if (pos <= P[0]) return 0;
    if (pos >= P[n - 1]) return this.tiempo;
    let lo = 0, hi = n - 1;            // P[lo] < pos <= P[hi]
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (P[m] < pos) lo = m; else hi = m;
    }
    const t0 = this.tiempoDe(lo), t1 = this.tiempoDe(hi);
    const f = (pos - P[lo]) / (P[hi] - P[lo]);
    return t0 + (t1 - t0) * f;
  }
}

/* ------------------------------------------------------------------ */
/* Almacenamiento                                                      */
/* ------------------------------------------------------------------ */

/*
 * Un fantasma por tipo de trazado: el de la bajada normal y el del reto. El
 * del reto guarda su fecha y se pisa al día siguiente; un fantasma de ayer no
 * sirve sobre el trazado de hoy. La firma de la pista evita reproducir uno
 * grabado sobre otra versión del trazado.
 */
const claveDe = trazado => CLAVE + (esReto(trazado) ? 'reto' : 'normal');

export function cargarFantasma(trazado, firma) {
  const o = leerJSON(claveDe(trazado));
  if (!o || o.trazado !== trazado || o.firma !== firma) return null;
  return Fantasma.desde(o);
}

// Devuelve el tamaño guardado en caracteres, o 0 si no se pudo.
export function guardarFantasma(trazado, firma, charId, grab) {
  if (!grab.completa) return 0;
  const o = grab.serializar({ trazado, firma, charId });
  return guardarJSON(claveDe(trazado), o) ? o.datos.length : 0;
}

/* ------------------------------------------------------------------ */

function aBase64(bytes) {
  let s = '';
  // En trozos: String.fromCharCode con 20.000 argumentos revienta la pila en
  // algunos navegadores.
  for (let i = 0; i < bytes.length; i += 0x2000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x2000));
  }
  return btoa(s);
}

function deBase64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
