/*
 * characters.js — Personajes con esqueleto articulado y animación.
 *
 * Cada personaje es una jerarquía de huesos con el pivote en la articulación:
 * rotar `muslo` arrastra la pantorrilla y el pie. Las superficies son suaves y
 * con proporciones humanas (cabeza, manos y ropa modeladas por código, sin
 * archivos externos).
 *
 * POSTURA. El cuerpo va atravesado sobre la tabla, con los pies en los ejes,
 * las rodillas dobladas hacia la punta de los pies y la vista al frente.
 */

import * as THREE from '../vendor/three.module.js';

export const ROSTER = [
  {
    id: 'rucio', nombre: 'El Rucio',
    desc: 'Alto y pesado. Agarra más velocidad en las rectas.',
    altura: 1.78, ancho: 1.0,
    stats: { velocidad: 1.06, giro: 0.94, salto: 0.97 },
    piel: 0xe0b184, pelo: 0xb08a4e, ojos: 0x4f7a94, barba: 0.16,
    torso: 0xc9502f, torso2: 0xe8e2d4, piernas: 0x35506f, zapatos: 0x22242a,
    gorro: 0x1f6d5a, tabla: 0x23252c, lija: 0xc0392b,
  },
  {
    id: 'colo', nombre: 'La Colo',
    desc: 'Ágil y liviana. Gira más cerrado y salta más alto.',
    altura: 1.68, ancho: 0.94,
    stats: { velocidad: 0.97, giro: 1.10, salto: 1.08 },
    piel: 0xe2b48c, pelo: 0x8a3f1d, ojos: 0x4d7048, mujer: true,
    torso: 0x7c4ba8, torso2: 0xf0d4e2, piernas: 0x2b3a4a, zapatos: 0xe8e2d4,
    coleta: true, tabla: 0x2a1f38, lija: 0x9b59b6,
  },
  {
    id: 'aranita', nombre: 'El Arañita',
    desc: 'Enmascarado y nervioso. Rapidísimo de manos.',
    altura: 1.28, ancho: 0.92,
    stats: { velocidad: 0.94, giro: 1.18, salto: 1.16 },
    piel: 0xc0392b, pelo: 0xc0392b, mascara: 'aranita',
    torso: 0xc0392b, torso2: 0x1f4fa8, piernas: 0x1f4fa8, zapatos: 0xc0392b,
    tabla: 0x1a1f2e, lija: 0xc0392b,
  },
  {
    id: 'porotito', nombre: 'El Porotito',
    desc: 'Enano y macizo. Cuesta botarlo, pero le cuesta partir.',
    altura: 1.06, ancho: 1.32,
    stats: { velocidad: 1.02, giro: 1.04, salto: 0.88 },
    piel: 0xcf9866, pelo: 0x2b2118, barba: 0.3, capucha: true,
    torso: 0xd9b23c, torso2: 0x3c6b45, piernas: 0x4a3f33, zapatos: 0x6b4a2c,
    gorro: 0xb03a2e, tabla: 0x4a3f33, lija: 0xd9b23c,
  },
  {
    id: 'murcielago', nombre: 'El Murciélago',
    desc: 'De capa y capucha. Pesado, estable, cero gracia.',
    altura: 1.86, ancho: 1.12,
    stats: { velocidad: 1.10, giro: 0.88, salto: 0.94 },
    piel: 0xc99a74, pelo: 0x22262e, mascara: 'murcielago',
    torso: 0x2f333c, torso2: 0x54585f, piernas: 0x23262d, zapatos: 0x16181c,
    capa: 0x1b1e24, tabla: 0x16181c, lija: 0x54585f,
  },
  {
    id: 'meteoro', nombre: 'El Meteoro',
    desc: 'Capa roja y traje azul. Salta como si volara.',
    altura: 1.84, ancho: 1.08,
    stats: { velocidad: 1.04, giro: 0.98, salto: 1.22 },
    piel: 0xdfae84, pelo: 0x1c1a22, ojos: 0x3b6ea5, rulo: true,
    torso: 0x1f4fa8, torso2: 0xd8332e, piernas: 0x1f4fa8, zapatos: 0xb02b26,
    capa: 0xd8332e, tabla: 0x1f4fa8, lija: 0xd8332e,
  },
];

export const DEFAULT_CHAR = 'rucio';

export function getChar(id) {
  return ROSTER.find(c => c.id === id) || ROSTER[0];
}

/* ------------------------------------------------------------------ */
/* Geometría                                                           */
/* ------------------------------------------------------------------ */

/*
 * Todo el cuerpo sale de «lofts»: una pila de secciones elípticas que se
 * interpolan con Catmull-Rom y se cosen en una superficie suave. Cada hueso es
 * UNA malla con color por vértice, así que un corredor completo son unas
 * veinte mallas y un solo material.
 */
const gauss = (x, y = 0) => Math.exp(-(x * x + y * y));
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const suave = (a, b, v) => { const t = clampN((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function catmull(filas, t) {
  const n = filas.length - 1;
  const i = Math.min(n - 1, Math.floor(t)), u = t - i;
  const p0 = filas[Math.max(0, i - 1)], p1 = filas[i];
  const p2 = filas[i + 1], p3 = filas[Math.min(n, i + 2)];
  return p1.map((_, j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * u +
    (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u +
    (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u * u * u));
}

// Cose una rejilla de anillos cerrados. Si queda con las caras hacia adentro
// (volumen con signo negativo) las da vuelta, así ningún llamador tiene que
// preocuparse del sentido en que recorre las secciones.
function coser(anillos, tapas = true) {
  const pos = [], idx = [], seg = anillos[0].length;
  for (const a of anillos) for (const p of a) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i < anillos.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const j2 = (j + 1) % seg;
      const a = i * seg + j, b = i * seg + j2, c = a + seg, d = b + seg;
      idx.push(a, c, b, b, c, d);
    }
  }
  if (tapas) {
    for (const i of [0, anillos.length - 1]) {
      const c = [0, 0, 0];
      for (const p of anillos[i]) for (let e = 0; e < 3; e++) c[e] += p[e] / seg;
      const ic = pos.length / 3;
      pos.push(...c);
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j, b = i * seg + (j + 1) % seg;
        if (i === 0) idx.push(ic, a, b); else idx.push(ic, b, a);
      }
    }
  }
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
         - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
         + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/*
 * filas: [s, rx, rz, cx, cz] a lo largo del eje. `n` es el exponente de la
 * superelipse (2 = elipse, 4 = casi rectángulo redondeado). `forma` permite
 * desplazar cada vértice: arrugas, músculos, lo que sea. Con eje 'z' la
 * sección queda vertical, que es como se modela una zapatilla.
 */
function loft(filas, { seg = 14, sub = 3, n = 2, eje = 'y', forma = null } = {}) {
  const f = filas.map(r => [r[0], r[1], r[2], r[3] || 0, r[4] || 0]);
  const pasos = (f.length - 1) * sub, anillos = [];
  for (let i = 0; i <= pasos; i++) {
    const [s, rx, rz, cx, cz] = catmull(f, i / sub);
    const an = [];
    for (let j = 0; j < seg; j++) {
      const t = j / seg * Math.PI * 2, c = Math.cos(t), d = Math.sin(t);
      const x = cx + Math.max(rx, 0.001) * Math.sign(c) * Math.abs(c) ** (2 / n);
      const z = cz + Math.max(rz, 0.001) * Math.sign(d) * Math.abs(d) ** (2 / n);
      const p = eje === 'y' ? [x, s, z] : [x, z, s];
      an.push(forma ? forma(p, t) : p);
    }
    anillos.push(an);
  }
  return coser(anillos);
}

const bola = (rx, ry, rz, x, y, z, seg = 12) =>
  new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7)).scale(rx, ry, rz).translate(x, y, z);

// Junta geometrías pintadas en una sola malla con color por vértice.
class Pieza {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  // `color` es un hex, o una función (x, y, z) => hex | THREE.Color.
  add(geo, color) {
    const base = this.pos.length / 3;
    const p = geo.attributes.position, n = geo.attributes.normal;
    const c = new THREE.Color();
    if (typeof color !== 'function') c.set(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      if (typeof color === 'function') c.set(color(p.getX(i), p.getY(i), p.getZ(i)));
      this.col.push(c.r, c.g, c.b);
    }
    if (geo.index) for (const v of geo.index.array) this.idx.push(base + v);
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    geo.dispose();
    return this;
  }
  malla(mat, escala = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.scale(escala, escala, escala);
    return new THREE.Mesh(g, mat);
  }
}

const mezcla = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

/* ------------------------------------------------------------------ */
/* Cabeza                                                              */
/* ------------------------------------------------------------------ */

// Perfil del cráneo, del mentón (y = 0) a la coronilla:
// [altura, medio ancho, frente (z+), nuca (z-)].
const CRANEO = [
  [0.000, 0.018, 0.074, 0.020], [0.010, 0.034, 0.083, -0.008],
  [0.035, 0.051, 0.085, -0.045], [0.065, 0.062, 0.086, -0.072],
  [0.095, 0.069, 0.087, -0.088], [0.125, 0.073, 0.088, -0.097],
  [0.155, 0.075, 0.089, -0.099], [0.185, 0.071, 0.080, -0.092],
  [0.210, 0.057, 0.060, -0.072], [0.227, 0.036, 0.036, -0.046],
  [0.236, 0.010, 0.008, -0.018],
];

// Punto de la superficie del cráneo. t = 0 mira al frente; `extra` infla hacia
// afuera (pelo, gorro y capucha son el mismo cráneo un poco más grande).
function craneo(y, t, extra = 0) {
  let i = 0;
  while (i < CRANEO.length - 2 && CRANEO[i + 1][0] < y) i++;
  const u = clampN((y - CRANEO[i][0]) / (CRANEO[i + 1][0] - CRANEO[i][0]), 0, 1);
  const [, w, f, b] = catmull(CRANEO, i + u);
  const arriba = extra * suave(0.15, 0.236, y);
  return [(w + extra) * Math.sin(t), y + arriba, (f + b) / 2 + ((f - b) / 2 + extra) * Math.cos(t)];
}

// Relieve de la cara: nariz, cuencas, cejas, pómulos, labios y mentón.
function relieve(x, y) {
  const ax = Math.abs(x);
  const nariz = y > 0.076 ? clampN((0.126 - y) / 0.05, 0, 1) : gauss((0.076 - y) / 0.006);
  return 0.023 * nariz * gauss(x / (0.0075 + 0.005 * nariz))
    - 0.010 * gauss((ax - 0.031) / 0.015, (y - 0.115) / 0.011)
    + 0.004 * gauss((ax - 0.030) / 0.020, (y - 0.135) / 0.008)
    + 0.004 * gauss((ax - 0.043) / 0.016, (y - 0.088) / 0.014)
    + 0.005 * gauss(x / 0.018, (y - 0.052) / 0.0045)
    + 0.005 * gauss(x / 0.016, (y - 0.043) / 0.0045)
    + 0.005 * gauss(x / 0.018, (y - 0.013) / 0.010);
}

function mallaCabeza(conCara) {
  const anillos = [], FIL = 40, SEG = 44;
  for (let i = 0; i <= FIL; i++) {
    const y = 0.236 * i / FIL, an = [];
    for (let j = 0; j < SEG; j++) {
      // Más vértices adelante, que es donde están los detalles.
      const q = j / SEG * Math.PI * 2 - Math.PI;
      const p = craneo(y, q - 0.55 * Math.sin(q));
      if (conCara && p[2] > 0.02) p[2] += relieve(p[0], y);
      an.push(p);
    }
    anillos.push(an);
  }
  return coser(anillos);
}

// Casquete sobre el cráneo desde `borde(t)` hasta la coronilla.
function casquete(borde, grosor, mechones = 0) {
  const anillos = [], FIL = 14, SEG = 44;
  for (let i = 0; i <= FIL; i++) {
    const u = i / FIL, an = [];
    for (let j = 0; j < SEG; j++) {
      const t = j / SEG * Math.PI * 2;
      const y = lerp(borde(t), 0.236, u);
      const g = grosor * (0.25 + 0.75 * suave(0, 0.18, u))
        + mechones * Math.sin(t * 13 + u * 4) * Math.sin(t * 5 + 1.7) * suave(0, 0.2, u) * (1 - u * 0.7);
      an.push(craneo(y, t, g));
    }
    anillos.push(an);
  }
  return coser(anillos);
}

function hacerCabeza(def) {
  const p = new Pieza();
  const heroe = def.mascara;
  const labio = mezcla(def.piel, 0xa03c38, def.mujer ? 0.62 : 0.32);
  const rubor = mezcla(def.piel, 0xc0563c, 0.22);

  if (heroe === 'aranita') {
    p.add(mallaCabeza(false), def.torso);
    // Telaraña: cintas finas pegadas a la superficie.
    const cinta = (a, b) => {
      const pos = [], idx = [];
      a.forEach((q, i) => {
        pos.push(...q, ...b[i]);
        if (i) idx.push(2*i-2, 2*i-1, 2*i, 2*i-1, 2*i+1, 2*i, 2*i-2, 2*i, 2*i-1, 2*i-1, 2*i, 2*i+1);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      // Normales del cráneo: con caras por ambos lados las calculadas se anulan.
      g.setAttribute('normal', new THREE.Float32BufferAttribute(
        pos.map((_, i) => { const o = i - i % 3, m = Math.hypot(pos[o], pos[o+1] - 0.12, pos[o+2]) || 1;
          return (pos[i] - (i % 3 === 1 ? 0.12 : 0)) / m; }), 3));
      g.setIndex(idx);
      p.add(g, 0x35100e);
    };
    for (let m = 0; m < 14; m++) {
      const t = (m + 0.5) / 14 * Math.PI * 2, a = [], b = [];
      for (let i = 0; i <= 24; i++) {
        const y = 0.012 + 0.218 * i / 24;
        a.push(craneo(y, t - 0.013, 0.0012)); b.push(craneo(y, t + 0.013, 0.0012));
      }
      cinta(a, b);
    }
    for (const y of [0.03, 0.06, 0.09, 0.125, 0.16, 0.19, 0.213]) {
      const a = [], b = [];
      for (let i = 0; i <= 56; i++) {
        const t = i / 56 * Math.PI * 2, yy = y - 0.006 * Math.abs(Math.sin(t * 7));
        a.push(craneo(yy - 0.0009, t, 0.0012)); b.push(craneo(yy + 0.0009, t, 0.0012));
      }
      cinta(a, b);
    }
    for (const s of [-1, 1]) {
      const lente = (e, z, c) => p.add(bola(0.025 * e, 0.0165 * e, 0.008, 0, 0, 0, 16)
        .rotateZ(s * 0.42).rotateY(s * 0.42).translate(s * 0.033, 0.118, z), c);
      lente(1.18, 0.0795, 0x111114);
      lente(0.95, 0.0825, 0xf4f6f8);
    }
  } else {
    const piel = (x, y, z) => {
      if (heroe === 'murcielago') {
        const boca = suave(0.074, 0.066, y) * suave(0.046, 0.038, Math.abs(x)) * suave(0.03, 0.045, z);
        if (boca < 1) return mezcla(def.torso, def.piel, boca);
      }
      if (z > 0.05 && Math.abs(x) < 0.025) {
        const l = gauss(x / 0.021, (y - 0.0475) / 0.0075);
        if (l > 0.35) return mezcla(def.piel, labio, clampN(l * 1.5, 0, 1));
      }
      const r = gauss((Math.abs(x) - 0.042) / 0.02, (y - 0.082) / 0.018) * (z > 0 ? 1 : 0);
      // Sombra de barba en los hombres, muy leve.
      const barba = def.barba ? def.barba * (1 - suave(0.045, 0.075, y)) * suave(-0.03, 0.03, z) : 0;
      return mezcla(mezcla(def.piel, rubor, r), def.pelo, barba);
    };
    p.add(mallaCabeza(true), piel);
    for (const s of [-1, 1]) {
      if (heroe === 'murcielago') {
        p.add(bola(0.015, 0.0055, 0.006, 0, 0, 0).rotateZ(s * 0.25).translate(s * 0.031, 0.117, 0.0735), 0xf0f2f4);
        p.add(loft([[0, 0.019, 0.012], [0.04, 0.014, 0.009], [0.085, 0.006, 0.005], [0.1, 0.001, 0.001]])
          .rotateZ(-s * 0.1).translate(s * 0.052, 0.195, -0.005), def.torso);
        continue;
      }
      p.add(bola(0.0135, 0.0092, 0.0115, s * 0.031, 0.1155, 0.0655), 0xf1ece4);
      p.add(bola(0.0058, 0.0062, 0.003, s * 0.0305, 0.1155, 0.0757), def.ojos ?? 0x4a2f1c);
      p.add(bola(0.0028, 0.003, 0.002, s * 0.0305, 0.1155, 0.0777, 8), 0x0c0a09);
      // Párpado superior y pestañas.
      p.add(bola(0.0155, 0.0042, 0.011, 0, 0, 0).rotateZ(-s * 0.08).translate(s * 0.031, 0.1235, 0.0672),
        mezcla(def.piel, 0x5a3020, 0.18));
      p.add(bola(0.0145, def.mujer ? 0.0019 : 0.0011, 0.0115, s * 0.031, 0.1205, 0.0672), 0x1a1210);
      // Ceja.
      p.add(bola(0.017, def.mujer ? 0.0022 : 0.0034, 0.004, 0, 0, 0)
        .rotateY(s * 0.32).rotateZ(-s * 0.1).translate(s * 0.032, 0.1375, 0.0845), mezcla(def.pelo, 0x1a1210, 0.35));
      // Oreja: pabellón y hueco.
      p.add(bola(0.007, 0.0215, 0.0145, 0, 0, 0).rotateY(s * 0.35).translate(s * 0.074, 0.107, -0.010), def.piel);
      p.add(bola(0.004, 0.0125, 0.0075, 0, 0, 0).rotateY(s * 0.35).translate(s * 0.0795, 0.109, -0.007), rubor);
    }
  }

  if (!heroe) {
    // Línea del pelo: alta en la frente, patilla a los lados, baja en la nuca.
    const largo = def.mujer ? 0.03 : 0.055;
    const linea = (t) => {
      const c = Math.cos(t);
      return c > 0.15 ? lerp(0.125, 0.188, suave(0.15, 0.75, c)) - 0.006 * gauss(Math.sin(t) / 0.12)
        : lerp(0.125, largo, suave(-0.15, -0.7, c) || suave(0.15, 0.7, -c));
    };
    p.add(casquete(linea, def.gorro ? 0.006 : 0.014, def.gorro ? 0.001 : 0.0035),
      (x, y) => mezcla(def.pelo, 0xffd9a0, 0.05 * (0.5 + 0.5 * Math.sin(x * 420 + y * 60))));
    if (def.rulo) {
      p.add(bola(0.03, 0.013, 0.017, 0.008, 0.207, 0.078), def.pelo);
      p.add(bola(0.010, 0.014, 0.007, -0.012, 0.187, 0.091), def.pelo);
    }
    if (def.coleta) {
      p.add(new THREE.TorusGeometry(0.017, 0.007, 8, 14).translate(0, 0.165, -0.112), def.torso);
      p.add(loft([[0.02, 0.012, 0.012, 0, 0.012], [0, 0.022, 0.020, 0, -0.012], [-0.05, 0.032, 0.026, 0, -0.030],
        [-0.13, 0.030, 0.023, 0.004, -0.036], [-0.20, 0.018, 0.015, 0.008, -0.028], [-0.245, 0.003, 0.003, 0.012, -0.016]],
        { seg: 16, forma: ([x, y, z], t) => { const m = 1 + 0.10 * Math.sin(t * 6 + y * 30); return [x * m, y, z]; } })
        .translate(0, 0.165, -0.115), def.pelo);
      for (const s of [-1, 1]) {      // mechones sueltos frente a la oreja
        p.add(loft([[0.05, 0.004, 0.007], [0, 0.006, 0.010], [-0.05, 0.005, 0.007], [-0.085, 0.001, 0.001]], { seg: 8 })
          .translate(s * 0.074, 0.115, 0.020), def.pelo);
      }
    }
    if (def.gorro) {
      // Jockey: casquete, botón y visera curva.
      p.add(casquete((t) => 0.150 + 0.008 * Math.cos(t), 0.019), def.gorro);
      p.add(bola(0.007, 0.004, 0.007, 0, 0.257, -0.005), def.gorro);
      const visera = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8, an = [];
        for (let j = 0; j < 24; j++) {
          const t = j / 24 * Math.PI * 2, x = Math.cos(t) * (0.078 - 0.030 * u ** 2.5);
          an.push([x, 0.163 - 0.014 * u - 4.2 * x * x + 0.0025 * Math.sin(t), 0.060 + 0.105 * u - 3 * x * x * (1 - u)]);
        }
        visera.push(an);
      }
      p.add(coser(visera), mezcla(def.gorro, 0x000000, 0.22));
    }
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Cuerpo                                                              */
/* ------------------------------------------------------------------ */

// Medidas en metros para un adulto de 1,78 m.
const MUSLO = 0.43, PANTORRILLA = 0.43, TOBILLO = 0.08;
const BRAZO = 0.28, ANTEBRAZO = 0.25;

// Arrugas de tela: poca amplitud y frecuencias que no calzan entre sí.
const arruga = (amp) => ([x, y, z], t) => {
  const m = amp * (Math.sin(y * 46 + t * 2) * 0.6 + Math.sin(y * 83 - t * 3 + 1) * 0.4);
  return [x + Math.cos(t) * m, y, z + Math.sin(t) * m];
};

function hacerTorso(def, a) {
  const p = new Pieza(), f = def.mujer, h = def.heroe;
  const cintura = f ? 0.114 : h ? 0.128 : 0.146, hombro = f ? 0.150 : 0.176;
  const base = h ? arruga(0) : arruga(0.0035);
  const filas = [
    [-0.095, h ? 0.140 : 0.166, h ? 0.104 : 0.130], [-0.04, f ? 0.142 : cintura + 0.010, h ? 0.108 : 0.120],
    [0.05, cintura, 0.098], [0.15, lerp(cintura, hombro, 0.45), 0.106],
    [0.26, hombro * 0.98, 0.120], [0.33, hombro * 1.06, 0.112], [0.375, hombro * 1.02, 0.090],
    [0.412, hombro * 0.70, 0.072], [0.445, 0.062, 0.058], [0.456, 0.050, 0.048],
  ].map(r => [r[0], r[1] * a, r[2] * lerp(1, a, 0.8)]);
  const g = loft(filas, {
    seg: 36, sub: 4, n: 2.35,
    forma: (q, t) => {
      const [x, y, z] = base(q, t), ax = Math.abs(x) / a;
      let dz = 0;
      if (z > 0) {
        if (f) dz = 0.030 * gauss((ax - 0.062) / 0.045, (y - 0.255) / 0.05);
        else dz = (h ? 0.018 : 0.008) * gauss((ax - 0.07) / 0.055, (y - 0.285) / 0.055);
        if (h) dz += 0.005 * gauss((ax - 0.03) / 0.022) * Math.max(0, Math.sin(y * 85)) * (1 - suave(0.18, 0.22, y));
      } else {
        dz = 0.009 * gauss(ax / 0.018) * suave(0, 0.1, y);         // surco de la espalda
      }
      return [x, y, z + dz];
    },
  });
  p.add(g, (x, y, z) => {
    const ax = Math.abs(x) / a;
    if (def.mascara === 'aranita') return ax > 0.095 + (y - 0.1) * 0.12 && y < 0.31 ? def.torso2 : def.torso;
    if (def.mascara === 'murcielago') return y < -0.045 ? 0x8a6d2c : def.torso2;
    if (h) return y < -0.045 ? 0xd9a531 : def.torso;
    return y > 0.175 && y < 0.235 ? def.torso2 : def.torso;        // franja de la polera
  });

  if (def.capucha) {
    p.add(loft([[-0.09, 0.03, 0.012], [-0.05, 0.095, 0.034], [0, 0.112, 0.046], [0.05, 0.085, 0.034], [0.07, 0.03, 0.012]],
      { seg: 20 }).rotateX(-0.35).translate(0, 0.375, -0.105 * a), mezcla(def.torso, 0x000000, 0.12));
    p.add(loft([[0, 0.085 * a, 0.012], [0.04, 0.080 * a, 0.016], [0.09, 0.055 * a, 0.012]], { seg: 16, n: 3 })
      .translate(0, -0.035, 0.105 * a), mezcla(def.torso, 0x000000, 0.10));
    for (const s of [-1, 1]) p.add(loft([[0, 0.003, 0.003], [-0.09, 0.003, 0.003], [-0.10, 0.005, 0.005]], { seg: 6 })
      .translate(s * 0.028, 0.385, 0.105 * a), 0xf0ead8);
  } else if (!h) {
    p.add(new THREE.TorusGeometry(0.060, 0.008, 8, 24).rotateX(Math.PI / 2 + 0.12).scale(1.05, 1, 0.95)
      .translate(0, 0.436, 0.002), mezcla(def.torso, 0x000000, 0.18));
  }
  if (h) {
    // Emblema del pecho.
    const e = new THREE.OctahedronGeometry(1, 0);
    if (def.mascara === 'murcielago') p.add(e.scale(0.075, 0.022, 0.010).translate(0, 0.285, 0.128 * a), 0x15161a);
    else if (def.mascara === 'aranita') p.add(e.scale(0.012, 0.030, 0.008).translate(0, 0.285, 0.122 * a), 0x15161a);
    else p.add(e.scale(0.050, 0.042, 0.010).translate(0, 0.285, 0.130 * a), 0xf0b93a);
  }
  return p;
}

function hacerPelvis(def, a) {
  const c = def.heroe && !def.mascara ? def.torso2 : def.mascara === 'murcielago' ? def.torso : def.piernas;
  return new Pieza().add(loft([
    [0.06, 0.090, 0.060], [0.03, 0.122, 0.082], [-0.02, 0.146, 0.106],
    [-0.07, 0.132, 0.106], [-0.105, 0.070, 0.070], [-0.115, 0.015, 0.02],
  ].map(r => [r[0], r[1] * a, r[2] * lerp(1, a, 0.8)]), { seg: 24, n: 2.3 }), c);
}

function hacerBrazo(def, a, s) {
  const p = new Pieza(), h = def.heroe, e = def.mujer ? 0.82 : h ? 1.08 : 1;
  const larga = h || def.capucha;
  const g = e * lerp(1, a, 0.7);
  const color = def.mascara === 'murcielago' ? def.torso2 : def.torso;
  p.add(loft([[0.040, 0.010, 0.012], [0.032, 0.034, 0.038], [0.000, 0.051, 0.057], [-0.06, 0.051, 0.055],
    [-0.13, 0.050, 0.051], [-0.21, 0.042, 0.043], [-0.28, 0.038, 0.039], [-0.315, 0.018, 0.02]]
    .map(r => [r[0], r[1] * g, r[2] * g]), { seg: 16, forma: h ? null : arruga(larga ? 0.003 : 0) }),
    larga ? color : def.piel);
  if (!larga) {
    p.add(loft([[0.048, 0.012, 0.014], [0.039, 0.040, 0.044], [0.002, 0.058, 0.065], [-0.07, 0.062, 0.066],
      [-0.155, 0.067, 0.066], [-0.160, 0.055, 0.055]].map(r => [r[0], r[1] * g, r[2] * g]),
      { seg: 18, forma: arruga(0.003) }), color);
    p.add(loft([[-0.144, 0.071, 0.071], [-0.163, 0.072, 0.072]].map(r => [r[0], r[1] * g, r[2] * g]), { seg: 18 }),
      def.torso2);
  }
  return p;
}

function hacerAntebrazo(def, a, s) {
  const p = new Pieza(), h = def.heroe, e = def.mujer ? 0.82 : h ? 1.05 : 1;
  const g = e * lerp(1, a, 0.7), larga = h || def.capucha;
  const guante = def.mascara === 'aranita' ? def.torso : def.mascara === 'murcielago' ? def.zapatos
    : h ? def.piel : def.piel;
  const manga = def.mascara === 'murcielago' ? def.torso2 : def.torso;
  const holgura = def.capucha ? 1.22 : 1;
  p.add(loft([[0.032, 0.015, 0.016], [0.015, 0.034, 0.035], [-0.05, 0.042, 0.041], [-0.12, 0.036, 0.035],
    [-0.20, 0.027, 0.025], [-0.25, 0.025, 0.021], [-0.265, 0.018, 0.016]]
    .map(r => [r[0], r[1] * g * holgura, r[2] * g * holgura]), { seg: 16, forma: def.capucha ? arruga(0.003) : null }),
    larga ? (x, y) => (def.mascara && y < -0.10 ? guante : manga) : def.piel);
  if (def.capucha) p.add(loft([[-0.225, 0.031, 0.029], [-0.255, 0.030, 0.028]].map(r => [r[0], r[1] * g * 1.1, r[2] * g * 1.1]),
    { seg: 16 }), mezcla(manga, 0x000000, 0.2));

  // Mano: la palma mira al cuerpo; dedos semiflectados y pulgar aparte.
  const m = def.mujer ? 0.88 : 1.02, mano = new Pieza();
  mano.add(loft([[0.012, 0.016, 0.022], [-0.015, 0.017, 0.030], [-0.055, 0.016, 0.041], [-0.085, 0.013, 0.040], [-0.095, 0.006, 0.034]],
    { seg: 14, n: 2.4 }), guante);
  const dedo = (l, r) => loft([[0.010, r * 0.8, r * 0.8], [0, r, r], [-l * 0.5, r * 0.95, r * 0.95, -s * l * 0.10],
    [-l * 0.9, r * 0.8, r * 0.8, -s * l * 0.32], [-l, r * 0.3, r * 0.3, -s * l * 0.38]], { seg: 8, sub: 2 });
  [[0.029, 0.066], [0.010, 0.074], [-0.010, 0.069], [-0.029, 0.054]].forEach(([z, l]) =>
    mano.add(dedo(l, 0.0092).rotateX(-z * 3).translate(0, -0.088, z), guante));
  mano.add(dedo(0.058, 0.0105).rotateX(-0.75).translate(-s * 0.006, -0.030, 0.032), guante);
  const mg = mano.malla(null, m).geometry;
  mg.translate(0, -0.262, 0);
  const col = mg.attributes.color;
  let i = 0;
  p.add(mg, () => new THREE.Color(col.getX(i), col.getY(i), col.getZ(i++)));
  return p;
}

function hacerMuslo(def, a) {
  const h = def.heroe, g = (def.mujer ? 0.94 : 1) * lerp(1, a, 0.75);
  const f = h || def.mujer
    ? [[0.05, 0.028, 0.032], [0.02, 0.062, 0.068], [-0.05, 0.080, 0.088], [-0.15, 0.076, 0.084], [-0.30, 0.060, 0.064], [-0.41, 0.053, 0.056], [-0.455, 0.040, 0.043], [-0.475, 0.012, 0.015]]
    : [[0.05, 0.030, 0.034], [0.02, 0.066, 0.072], [-0.05, 0.086, 0.094], [-0.15, 0.086, 0.092], [-0.30, 0.075, 0.078], [-0.41, 0.069, 0.071], [-0.46, 0.050, 0.052], [-0.485, 0.015, 0.018]];
  return new Pieza().add(loft(f.map(r => [r[0], r[1] * g, r[2] * g]), { seg: 20, forma: arruga(h ? 0 : 0.0035) }), def.piernas);
}

function hacerPantorrilla(def, a) {
  const p = new Pieza(), h = def.heroe, g = (def.mujer ? 0.94 : 1) * lerp(1, a, 0.6);
  const f = h || def.mujer
    ? [[0.045, 0.012, 0.015], [0.03, 0.038, 0.042], [-0.02, 0.052, 0.054], [-0.12, 0.053, 0.060, 0, -0.012], [-0.26, 0.041, 0.043, 0, -0.006], [-0.37, 0.037, 0.040], [-0.405, 0.040, 0.043]]
    : [[0.045, 0.015, 0.018], [0.03, 0.050, 0.054], [-0.02, 0.066, 0.069], [-0.12, 0.066, 0.070, 0, -0.008], [-0.26, 0.062, 0.065, 0, -0.004], [-0.37, 0.062, 0.067], [-0.395, 0.060, 0.065]];
  p.add(loft(f.map(r => [r[0], r[1] * g, r[2] * g, 0, r[4] || 0]), {
    seg: 20, sub: 4,
    // La tela se amontona sobre la zapatilla.
    forma: ([x, y, z], t) => arruga(h ? 0 : 0.003 + 0.004 * suave(-0.25, -0.38, y) + 0.004 * suave(0.25, 0.38, -y))([x, y, z], t),
  }), (x, y) => (h && y < -0.16 ? def.zapatos : def.piernas));
  if (h) p.add(loft([[-0.15, 0.052, 0.056, 0, -0.008], [-0.175, 0.053, 0.057, 0, -0.008]].map(r => [r[0], r[1] * g, r[2] * g, 0, r[4]]),
    { seg: 20 }), mezcla(def.zapatos, 0x000000, 0.2));
  else p.add(loft([[-0.365, 0.066, 0.071], [-0.398, 0.066, 0.071]].map(r => [r[0], r[1] * g, r[2] * g]), { seg: 20 }),
    mezcla(def.piernas, 0xffffff, 0.14));
  // Calcetín, para que no se vea hueco entre el pantalón y la zapatilla.
  p.add(loft([[-0.35, 0.034, 0.038], [-0.44, 0.034, 0.040]], { seg: 14 }), h ? def.zapatos : 0xe9e4da);
  return p;
}

// Zapatilla de skate. Origen en el tobillo; la suela queda en y = -TOBILLO.
function hacerPie(def) {
  const p = new Pieza(), y0 = -TOBILLO;
  p.add(loft([[-0.078, 0.018, 0.022, 0, y0 + 0.040], [-0.070, 0.034, 0.040, 0, y0 + 0.050], [-0.03, 0.040, 0.050, 0, y0 + 0.060],
    [0.02, 0.041, 0.044, 0, y0 + 0.056], [0.075, 0.046, 0.030, 0, y0 + 0.044], [0.13, 0.048, 0.022, 0, y0 + 0.036],
    [0.170, 0.038, 0.017, 0, y0 + 0.030], [0.186, 0.014, 0.010, 0, y0 + 0.026]],
    { eje: 'z', seg: 20, n: 2.4 }), def.zapatos);
  const suela = def.heroe ? mezcla(def.zapatos, 0x000000, 0.35) : 0xf0ebdf;
  p.add(loft([[-0.084, 0.020, 0.011, 0, y0 + 0.012], [-0.076, 0.036, 0.012, 0, y0 + 0.012], [-0.02, 0.041, 0.012, 0, y0 + 0.012],
    [0.06, 0.046, 0.012, 0, y0 + 0.012], [0.13, 0.051, 0.012, 0, y0 + 0.012], [0.176, 0.040, 0.012, 0, y0 + 0.013],
    [0.194, 0.016, 0.010, 0, y0 + 0.014]], { eje: 'z', seg: 20, n: 4 }), suela);
  if (!def.heroe) {
    p.add(bola(0.020, 0.012, 0.040, 0, y0 + 0.090, 0.035).rotateX(0), mezcla(def.zapatos, 0xffffff, 0.18));
    for (let i = 0; i < 4; i++) p.add(new THREE.CapsuleGeometry(0.0032, 0.036, 3, 6).rotateZ(Math.PI / 2)
      .translate(0, y0 + 0.098 - i * 0.0088, 0.040 + i * 0.018), 0xf6f2e8);
  }
  return p;
}

/* ---- Tabla -------------------------------------------------------- */

const EJES = 0.215;                    // distancia de cada truck al centro
const ALTO_TABLA = 0.086;              // del eje del deck al suelo

function hacerTabla(def) {
  const p = new Pieza();
  // Deck «popsicle»: puntas redondas que suben y un leve concavo.
  const lamina = (y0, y1, e) => {
    const an = [], N = 36;
    for (let i = 0; i <= N; i++) {
      const z = (i / N * 2 - 1) * (0.415 - e), az = Math.abs(z);
      const w = (0.104 - e) * Math.sqrt(Math.max(0.0004, 1 - clampN((az - 0.30) / (0.115 - e), 0, 1) ** 2));
      const alza = 0.42 * Math.max(0, az - 0.275) + 0;
      const fila = [];
      for (let j = 0; j <= 8; j++) { const x = (j / 4 - 1) * w; fila.push([x, y1 + alza + 0.55 * x * x, z]); }
      for (let j = 8; j >= 0; j--) { const x = (j / 4 - 1) * w; fila.push([x, y0 + alza + 0.55 * x * x, z]); }
      an.push(fila);
    }
    return coser(an);
  };
  p.add(lamina(-0.006, 0.005, 0), 0xc79a62);              // canto de madera
  p.add(lamina(0.003, 0.0068, 0.0015), 0x1b1b1e);         // lija
  p.add(lamina(-0.0078, -0.004, 0.0015), (x, y, z) =>     // gráfica de abajo
    (Math.abs(Math.abs(z) - 0.12 - x * 0.6) < 0.03 ? def.tabla : def.lija));
  for (const s of [-1, 1]) {
    p.add(new THREE.BoxGeometry(0.055, 0.010, 0.080).translate(0, -0.012, s * EJES), 0x55585e);
    p.add(new THREE.CylinderGeometry(0.012, 0.022, 0.034, 10).translate(0, -0.034, s * EJES), 0xa4a9b0);
    p.add(new THREE.CylinderGeometry(0.009, 0.009, 0.185, 10).rotateZ(Math.PI / 2).translate(0, -0.056, s * EJES), 0xb9bec5);
    for (const x of [-1, 1]) {
      p.add(new THREE.CylinderGeometry(0.029, 0.029, 0.034, 18).rotateZ(Math.PI / 2)
        .translate(x * 0.083, -0.057, s * EJES), 0xefe8d6);
      p.add(new THREE.CylinderGeometry(0.011, 0.011, 0.037, 10).rotateZ(Math.PI / 2)
        .translate(x * 0.083, -0.057, s * EJES), 0x4a4d52);
    }
  }
  return p;
}

function hacerCapa(color, k, a) {
  const g = new THREE.PlaneGeometry(1, 1, 24, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = 0.5 - p.getY(i);
    const w = lerp(0.165, 0.30, v) * a;
    p.setXYZ(i, u * w * k, (-v * 0.86 - 0.03 * u * u * (1 - v)) * k,
      ((0.10 * u * u * (1 - v)) - 0.028 * v * Math.cos(u * 11) - 0.05 * v) * k);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide }));
}

/* ------------------------------------------------------------------ */

/*
 * Escala general: un poco bajo el tamaño real, porque la cámara y la calle
 * están calibradas para corredores compactos.
 */
const ESCALA = 0.88;

export function buildCharacter(ficha) {
  const def = { ...ficha, heroe: !!(ficha.mascara || ficha.capa) };
  const k = def.altura / 1.78 * ESCALA;
  const a = def.ancho ?? 1;
  // Los bajitos tienen la cabeza proporcionalmente más grande, como en la vida.
  const kc = lerp(k, ESCALA, 0.45);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: def.heroe ? 0.58 : 0.8 });
  const hueso = (padre, x, y, z, pieza, esc = k) => {
    const g = new THREE.Group();
    g.position.set(x * k, y * k, z * k);
    if (pieza) g.add(pieza.malla(mat, esc));
    padre.add(g);
    return g;
  };

  const root = new THREE.Group();
  root.position.y = ALTO_TABLA;                 // las ruedas apoyan en la calle
  const board = new THREE.Group();
  board.add(hacerTabla(def).malla(mat));
  root.add(board);

  const cuerpo = new THREE.Group();
  root.add(cuerpo);
  const pelvis = hueso(cuerpo, 0, 0.9, 0, hacerPelvis(def, a));
  const torso = hueso(pelvis, 0, 0.09, 0, hacerTorso(def, a));
  torso.rotation.order = 'YXZ';

  let capa = null;
  if (def.capa) {
    capa = new THREE.Group();
    capa.position.set(0, 0.405 * k, -0.075 * k * a);
    capa.add(hacerCapa(def.capa, k, a));
    torso.add(capa);
  }

  const cuello = hueso(torso, 0, 0.43, -0.004, null);
  cuello.rotation.order = 'YXZ';
  const colorCuello = def.mascara ? def.torso : def.piel;
  const rc = def.mujer ? 0.040 : 0.052;
  cuello.add(new Pieza().add(loft([[-0.04, rc * 1.25, rc * 1.2], [0.02, rc, rc], [0.075, rc * 0.96, rc, 0, 0.004],
    [0.115, rc * 0.9, rc * 0.9, 0, 0.004]], { seg: 18 }), colorCuello).malla(mat, k));
  const cabeza = hueso(cuello, 0, 0.044, 0.014, hacerCabeza(def), kc);

  const rig = { root, board, cuerpo, pelvis, torso, cuello, cabeza, capa, escala: k, ancho: a, def };
  const hx = (def.mujer ? 0.142 : 0.172) * a;
  for (const [nom, s] of [['I', -1], ['D', 1]]) {
    const hombro = hueso(torso, s * hx, 0.348, -0.004, hacerBrazo(def, a, s));
    rig['hombro' + nom] = hombro;
    rig['codo' + nom] = hueso(hombro, 0, -BRAZO, 0, hacerAntebrazo(def, a, s));
  }
  // Regular: el pie izquierdo (x+ del cuerpo) va adelante.
  for (const [nom, s] of [['Del', 1], ['Tra', -1]]) {
    const muslo = hueso(pelvis, s * 0.078 * a, -0.03, 0, hacerMuslo(def, a));
    const rodilla = hueso(muslo, 0, -MUSLO, 0, hacerPantorrilla(def, a));
    rig['muslo' + nom] = muslo;
    rig['rodilla' + nom] = rodilla;
    rig['pie' + nom] = hueso(rodilla, 0, -PANTORRILLA, 0, hacerPie(def));
  }
  // Separación de pies sobre la tabla; los bajitos se paran más juntos.
  rig.stance = 0.225 * Math.sqrt(k / ESCALA);
  return rig;
}

/* ------------------------------------------------------------------ */
/* Animación                                                           */
/* ------------------------------------------------------------------ */

const EJE_Y = new THREE.Vector3(0, 1, 0), EJE_X = new THREE.Vector3(1, 0, 0);
const vD = new THREE.Vector3(), vX = new THREE.Vector3(), vY = new THREE.Vector3(), vZ = new THREE.Vector3();
const mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
const diana = new THREE.Vector3();

/*
 * Cinemática inversa de dos huesos iguales en 3D. `obj` es el tobillo en el
 * espacio de `cuerpo`; la rodilla se dobla hacia donde apunta el pie (`giro`,
 * también relativo al cuerpo). El pie se contrarrota para quedar plano.
 */
function plantarPie(rig, nom, obj, giro, punta = 0) {
  const muslo = rig['muslo' + nom], rodilla = rig['rodilla' + nom], pie = rig['pie' + nom];
  const L = MUSLO * rig.escala;
  vD.copy(obj).sub(rig.pelvis.position).sub(muslo.position);
  const d = clampN(vD.length(), 0.25 * L, 1.995 * L);
  vD.normalize();
  const alfa = Math.acos(d / (2 * L));
  vZ.set(Math.sin(giro), 0, Math.cos(giro));
  vZ.addScaledVector(vD, -vZ.dot(vD)).normalize();
  vY.copy(vD).multiplyScalar(Math.cos(alfa)).addScaledVector(vZ, Math.sin(alfa)).negate();
  vX.crossVectors(vY, vZ).normalize();
  vZ.crossVectors(vX, vY);
  muslo.quaternion.setFromRotationMatrix(mB.makeBasis(vX, vY, vZ));
  rodilla.rotation.x = 2 * alfa;
  qA.copy(muslo.quaternion).multiply(rodilla.quaternion).invert();
  qB.setFromAxisAngle(EJE_Y, giro);
  pie.quaternion.copy(qA).multiply(qB).multiply(qA.setFromAxisAngle(EJE_X, punta));
}

export function poseCharacter(rig, s, dt, t) {
  const k = rig.escala;
  const sm = 1 - Math.exp(-dt * 14);
  const st = rig.state || (rig.state = { crouch: 0, air: 0, grind: 0, push: 0, bail: 0 });

  st.crouch = lerp(st.crouch, s.crouch, sm);
  st.air    = lerp(st.air, s.airborne ? 1 : 0, sm);
  st.grind  = lerp(st.grind, s.grinding ? 1 : 0, sm);
  st.bail   = lerp(st.bail, s.bailing ? 1 : 0, 1 - Math.exp(-dt * 8));
  const empujando = s.pushing && !s.airborne && !s.grinding && !s.bailing;
  st.push = lerp(st.push, empujando ? 1 : 0, sm);
  const { crouch, air, grind, bail, push } = st;
  const fase = t * 7.5, ciclo = Math.sin(fase);
  const lean = s.lean;

  // --- Tronco -----------------------------------------------------------
  const flex = clampN(0.22 + crouch * 0.62 + air * 0.35 + grind * 0.3 + Math.abs(lean) * 0.15, 0, 1);
  const respira = Math.sin(t * 2.1) * 0.004;
  const yaw = lerp(-1.18 + lean * 0.2 - grind * 0.2, -0.5, push);
  rig.cuerpo.rotation.set(0, yaw, 0);
  rig.pelvis.position.set(0,
    (TOBILLO + 0.865 - flex * 0.34 - push * 0.05 + respira) * k, -(0.02 + flex * 0.10) * k);
  const inclina = 0.12 + flex * 0.62 + push * 0.12;
  const torsion = 0.38 * (1 - push * 0.6) + lean * 0.25;
  // La cadera acompaña parte de la inclinación: si se dobla sólo la cintura, el
  // pantalón atraviesa la polera por delante.
  rig.pelvis.children[0].rotation.set(inclina * 0.55, torsion * 0.4, 0);
  rig.torso.rotation.set(inclina, torsion, 0);

  // La cabeza mira hacia donde va la tabla, no hacia donde va el pecho.
  rig.cuello.rotation.set(-inclina * 0.72, clampN(-(yaw + torsion) - lean * 0.2, -1.25, 1.25), 0);

  // --- Piernas ------------------------------------------------------------
  // Las dianas se definen en el espacio de la TABLA y se pasan al del cuerpo,
  // así los pies quedan sobre los ejes aunque el cuerpo gire.
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const piso = 0.007 + TOBILLO * k;
  const pone = (nom, x, y, z, giro, punta) => {
    diana.set(x * cy - z * sy, y, x * sy + z * cy);
    if (bail > 0.01) {
      const l = nom === 'Del' ? 1 : -1;
      vX.set(l * 0.2 * k, rig.pelvis.position.y - (0.62 + 0.12 * Math.sin(t * 9 + l)) * k, 0.2 * Math.sin(t * 8 + l * 2) * k);
      diana.lerp(vX, bail);
    }
    plantarPie(rig, nom, diana, giro - yaw, punta);
  };
  // En el aire las rodillas se recogen y dejan girar la tabla debajo.
  const alto = piso + air * 0.13 * k;
  // El tobillo está hacia el talón: se corre para centrar la zapatilla.
  const talon = 0.05 * k;
  if (bail > 0.01) rig.pelvis.position.y = lerp(rig.pelvis.position.y, 0.2 * k, bail);
  pone('Del', talon * (1 - push * 0.8), alto, rig.stance, lerp(-1.2, -0.35, push), 0);

  // Empuje: el pie trasero baja a la calle por el lado de los dedos, barre
  // hacia atrás apoyado y vuelve adelante por el aire.
  const vuelo = Math.max(0, -ciclo);
  pone('Tra',
    lerp(talon, -0.19, push),
    lerp(alto, TOBILLO * k - ALTO_TABLA + 0.01 + vuelo * 0.14 * k, push),
    lerp(-rig.stance, (0.02 + Math.cos(fase) * 0.34) * k, push),
    lerp(-1.62, -0.08, push), push * (0.35 * Math.max(0, -Math.cos(fase))));

  // --- Brazos ---------------------------------------------------------------
  // rotation.z abre hacia el lado de cada brazo; rotation.x negativa adelanta.
  const abre = 0.42 + Math.abs(lean) * 0.5 + grind * 0.65 + air * 0.55 - push * 0.2;
  const braceo = Math.cos(fase) * push * 0.6;
  rig.hombroD.rotation.set(-0.22 - flex * 0.35 + braceo, 0,  (abre + lean * 0.25));
  rig.hombroI.rotation.set(-0.02 - flex * 0.25 - braceo, 0, -(abre + 0.12 - lean * 0.25));
  rig.codoD.rotation.x = -0.42 - air * 0.3 - crouch * 0.35 - push * 0.35;
  rig.codoI.rotation.x = -0.55 - air * 0.3 - crouch * 0.35 - push * 0.35;

  // --- Capa: se levanta con la velocidad y flamea -----------------------------
  if (rig.capa) {
    const v = s.speedRatio || 0;
    // El torso inclinado ya la echa hacia atrás: se descuenta para que cuelgue.
    rig.capa.rotation.x = Math.max(0.06, 0.12 - inclina * 0.6 + v * 0.7 + air * 0.2) + Math.sin(t * 9) * 0.05 * v;
    rig.capa.rotation.z = Math.sin(t * 6 + 1) * (0.03 + v * 0.10);
  }

  // --- Caída --------------------------------------------------------------------
  rig.cuerpo.position.y = bail * 0.16 * k;        // tendido, que no se hunda en la calle
  if (bail > 0.01) {
    rig.cuerpo.rotation.z = bail * Math.sin(t * 11) * 1.5;
    rig.cuerpo.rotation.x = bail * 1.35;
    rig.hombroD.rotation.z = lerp(rig.hombroD.rotation.z, 2.0, bail);
    rig.hombroI.rotation.z = lerp(rig.hombroI.rotation.z, -2.0, bail);
    rig.board.rotation.y = bail * t * 6;
    rig.board.position.set(bail * 0.5, bail * 0.12, bail * 0.3);
  } else {
    rig.board.rotation.y = 0;
    rig.board.position.set(0, 0, 0);
  }
}
