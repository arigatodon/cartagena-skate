/*
 * textures.js — Texturas generadas por código (canvas 2D -> CanvasTexture).
 *
 * No hay archivos de imagen: todo se dibuja al arrancar. Son ~15 texturas de
 * 256-512 px, cuestan unos pocos ms y evitan cualquier dependencia externa.
 *
 * Regla al ajustarlas: la textura del asfalto se repite cada 16 m a lo largo de
 * 2 km, así que cualquier mancha marcada se convierte en un patrón que se ve
 * recorrer toda la avenida. El grano va fuerte, los manchones muy suaves.
 */

import * as THREE from '../vendor/three.module.js';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(key, w, h, draw, { repeat = [1, 1], aniso = 8 } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = canvas(w, h);
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  cache.set(key, t);
  return t;
}

// Ruido granulado reutilizable.
function grain(g, w, h, base, spread, alpha) {
  for (let i = 0; i < w * h * 0.06; i++) {
    const v = base + Math.random() * spread;
    g.fillStyle = `rgba(${v | 0},${v | 0},${(v + 4) | 0},${alpha * Math.random()})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

/* ------------------------------------------------------------------ */
/* Calzada                                                             */
/* ------------------------------------------------------------------ */

// Asfalto de 16 x 16 m con eje segmentado y líneas de borde.
export const asfalto = () => tex('asfalto', 512, 512, (g, S) => {
  g.fillStyle = '#6d6a70'; g.fillRect(0, 0, S, S);
  grain(g, S, S, 74, 34, 0.26);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(52,52,58,${0.05 + Math.random() * 0.05})`;
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 18 + Math.random() * 40,
              10 + Math.random() * 22, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Grietas. Van MUY tenues: la textura se repite cada 16 m sobre 2 km, y con
  // trazo marcado dejan de leerse como grietas y parecen rayones pintados.
  g.strokeStyle = 'rgba(48,48,54,0.16)'; g.lineWidth = 0.9;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    let x = Math.random() * S, y = Math.random() * S;
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 30; y += (Math.random() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = 'rgba(232,228,214,0.72)';
  for (let y = 0; y < S; y += 192) g.fillRect(S / 2 - 4, y, 8, 96);
  g.fillStyle = 'rgba(228,224,210,0.38)';
  g.fillRect(20, 0, 6, S); g.fillRect(S - 26, 0, 6, S);
});

// Vereda de baldosas, con las juntas marcadas.
export const vereda = () => tex('vereda', 256, 256, (g, S) => {
  g.fillStyle = '#b3ada1'; g.fillRect(0, 0, S, S);
  grain(g, S, S, 150, 40, 0.2);
  g.strokeStyle = 'rgba(120,114,104,0.6)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = (i / 4) * S;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
  }
}, { repeat: [1, 1] });

/* ------------------------------------------------------------------ */
/* Superficies naturales                                               */
/* ------------------------------------------------------------------ */

export const arena = () => tex('arena', 256, 256, (g, S) => {
  g.fillStyle = '#d9c9a4'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = 190 + Math.random() * 50;
    g.fillStyle = `rgba(${v | 0},${(v - 14) | 0},${(v - 48) | 0},${Math.random() * 0.5})`;
    g.fillRect(Math.random() * S, Math.random() * S, 1.5, 1.5);
  }
  // Ondulaciones que deja la marea.
  g.strokeStyle = 'rgba(178,160,128,0.28)'; g.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    const y = Math.random() * S;
    g.moveTo(0, y);
    for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 5);
    g.stroke();
  }
});

export const cerro = () => tex('cerro', 256, 256, (g, S) => {
  g.fillStyle = '#8d8358'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 6000; i++) {
    const verde = Math.random() < 0.45;
    const v = 110 + Math.random() * 60;
    g.fillStyle = verde ? `rgba(${(v * 0.6) | 0},${v | 0},${(v * 0.5) | 0},${Math.random() * 0.5})`
                        : `rgba(${v | 0},${(v * 0.92) | 0},${(v * 0.62) | 0},${Math.random() * 0.5})`;
    g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
});

export const mar = () => tex('mar', 256, 256, (g, S) => {
  g.fillStyle = '#2b6b8c'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 300; i++) {
    g.strokeStyle = `rgba(190,225,238,${0.05 + Math.random() * 0.18})`;
    g.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * S, w = 12 + Math.random() * 52, x = Math.random() * S;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke();
  }
}, { repeat: [80, 80] });

// Espuma de la rompiente, para el borde de la playa.
export const espuma = () => tex('espuma', 256, 64, (g, W, H) => {
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grd.addColorStop(1, 'rgba(255,255,255,0.1)');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 120; i++) {
    g.beginPath();
    g.arc(Math.random() * W, Math.random() * H, 3 + Math.random() * 10, 0, Math.PI * 2);
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.6})`; g.fill();
  }
}, { repeat: [40, 1] });

/* ------------------------------------------------------------------ */
/* Edificación                                                         */
/* ------------------------------------------------------------------ */

/*
 * Mapa de luz de una fachada: negro, con algunas ventanas prendidas. Es
 * atardecer y ya hay gente en casa; son también lo que alimenta el resplandor.
 * Hay que pedir primero la fachada, que es la que anota dónde van las ventanas.
 */
const encendidas = new Map();
export const luzDe = (clave, seed) => tex(`luz-${clave}`, 256, 256, (g, S) => {
  const rnd = mulberry(seed * 31 + 5);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  for (const [x, y, w, h] of encendidas.get(clave) || []) {
    if (rnd() < 0.5) continue;
    const grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, '#ffd98a'); grd.addColorStop(1, '#e8842f');
    g.fillStyle = grd; g.fillRect(x, y, w, h);
    g.fillStyle = '#1a0d04'; g.fillRect(x + w / 2 - 2, y, 4, h);
  }
});

/*
 * Fachada de casa costera chilena: muro estucado, zócalo, puerta y ventanas.
 * `seed` decide colores y disposición, así que la misma llamada da siempre la
 * misma casa y el pueblo no cambia entre partidas.
 */
export const fachada = (seed) => tex(`fachada${seed}`, 256, 256, (g, S) => {
  const rnd = mulberry(seed);
  // Colores de puerto: el sol de frente deja las fachadas a contraluz, y con
  // tonos crema todas terminaban del mismo gris.
  const PARED = ['#e8c07a', '#d9735a', '#f0dcb4', '#6fb0a6', '#e39a72',
                 '#7fa6cf', '#f2e3c0', '#8fb87a', '#d98f9b', '#efb94f',
                 '#5f9fb8', '#c96f4a'];
  const luces = [];
  const base = PARED[(rnd() * PARED.length) | 0];
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  grain(g, S, S, 200, 40, 0.10);

  // Manchas de humedad y desconchado: el salitre pega fuerte en la costa.
  for (let i = 0; i < 10; i++) {
    g.fillStyle = `rgba(120,110,95,${0.03 + rnd() * 0.07})`;
    g.beginPath();
    g.ellipse(rnd() * S, S * (0.55 + rnd() * 0.45), 12 + rnd() * 40, 10 + rnd() * 30, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Zócalo
  g.fillStyle = `rgba(90,80,70,0.28)`; g.fillRect(0, S - 34, S, 34);

  // Ventanas
  const marco = rnd() < 0.5 ? '#7a6a58' : '#e8e4da';
  const filas = rnd() < 0.4 ? 2 : 1;
  for (let f = 0; f < filas; f++) {
    const y = 34 + f * 96;
    for (let k = 0; k < 3; k++) {
      if (rnd() < 0.22) continue;
      const x = 26 + k * 78;
      g.fillStyle = marco; g.fillRect(x - 4, y - 4, 56, 52);
      g.fillStyle = '#39505e'; g.fillRect(x, y, 48, 44);
      luces.push([x, y, 48, 44]);
      g.fillStyle = 'rgba(255,255,255,0.20)';
      g.beginPath(); g.moveTo(x, y + 44); g.lineTo(x + 48, y); g.lineTo(x + 48, y + 14); g.lineTo(x + 16, y + 44);
      g.closePath(); g.fill();
      g.fillStyle = marco; g.fillRect(x + 22, y, 4, 44);
    }
  }
  // Puerta
  const px = 20 + rnd() * 150;
  g.fillStyle = rnd() < 0.5 ? '#7d4a2c' : '#3d5a6c';
  g.fillRect(px, S - 96, 46, 62);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px + 38, S - 68, 5, 5);
  encendidas.set(`fachada${seed}`, luces);
});

// Local comercial con toldo y letrero: para el centro y la plaza.
export const local = (seed) => tex(`local${seed}`, 256, 256, (g, S) => {
  const rnd = mulberry(seed * 7 + 13);
  const COL = ['#c0392b', '#1f7a4d', '#2b6ba8', '#d68910', '#7d3c98', '#c94f7c'];
  const base = COL[(rnd() * COL.length) | 0];
  g.fillStyle = '#ddd6c8'; g.fillRect(0, 0, S, S);
  grain(g, S, S, 205, 35, 0.10);
  // Franja de letrero
  g.fillStyle = base; g.fillRect(0, 30, S, 54);
  // Texto simulado (bloques): evita depender de fuentes.
  g.fillStyle = 'rgba(255,255,255,0.9)';
  let x = 24;
  const n = 4 + ((rnd() * 5) | 0);
  for (let i = 0; i < n; i++) {
    const w = 10 + rnd() * 20;
    if (x + w > S - 20) break;
    g.fillRect(x, 46, w, 22); x += w + 8;
  }
  // Vitrina
  g.fillStyle = '#2f4753'; g.fillRect(16, 110, S - 32, 110);
  encendidas.set(`local${seed}`, [[16, 112, 70, 106], [92, 112, 70, 106], [168, 112, 70, 106]]);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath(); g.moveTo(16, 220); g.lineTo(S - 32, 110); g.lineTo(S - 32, 150); g.lineTo(80, 220);
  g.closePath(); g.fill();
  // Toldo rayado
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i % 2 ? base : '#efe7d6';
    g.fillRect(i * (S / 12), 88, S / 12, 20);
  }
});

/*
 * Muro de piedra canteada, como el zócalo de la casa del pescador de Condell:
 * bolones irregulares grises con junta de mortero claro.
 */
export const piedra = () => tex('piedra', 256, 256, (g, S) => {
  const rnd = mulberry(0x91ED4A);
  g.fillStyle = '#b9b2a2'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 34) {
    for (let x = -10; x < S; x += 44) {
      const off = ((y / 34) % 2) * 20;
      const v = 92 + rnd() * 60;
      g.fillStyle = `rgb(${v | 0},${(v * 0.96) | 0},${(v * 0.88) | 0})`;
      g.beginPath();
      g.ellipse(x + off + 20 + rnd() * 6, y + 16 + rnd() * 4,
                17 + rnd() * 7, 12 + rnd() * 4, rnd() * 0.6 - 0.3, 0, Math.PI * 2);
      g.fill();
    }
  }
}, { repeat: [2, 1] });

/*
 * El mural del pescador de la bajada por Condell: la casa blanca con el
 * clásico dibujo del pescador cargando la vara con la pesca al hombro,
 * parado sobre la arena con la red tendida.
 */
export const muralPescador = () => tex('muralPescador', 256, 256, (g, S) => {
  // Muro encalado con marco oscuro, como el original.
  g.fillStyle = '#efe9db'; g.fillRect(0, 0, S, S);
  grain(g, S, S, 215, 30, 0.08);
  g.strokeStyle = '#4a4238'; g.lineWidth = 7;
  g.strokeRect(8, 8, S - 16, S - 16);

  // Arena y la red tendida a los pies.
  g.fillStyle = '#d9c08a';
  g.beginPath();
  g.moveTo(12, S - 60); g.quadraticCurveTo(S / 2, S - 92, S - 12, S - 56);
  g.lineTo(S - 12, S - 12); g.lineTo(12, S - 12); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(122,96,58,0.55)'; g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    g.beginPath(); g.moveTo(60 + i * 8, S - 74); g.lineTo(150 + i * 14, S - 22); g.stroke();
    g.beginPath(); g.moveTo(150 - i * 12, S - 78); g.lineTo(60 + i * 16, S - 20); g.stroke();
  }

  // El pescador: pantalón arremangado, camisa amarilla, al hombro la vara.
  g.fillStyle = '#5a6858';                                   // pantalón
  g.fillRect(116, 150, 12, 46); g.fillRect(132, 150, 12, 46);
  g.fillStyle = '#c9a11f';                                   // camisa amarilla
  g.fillRect(108, 96, 44, 58);
  g.fillRect(96, 100, 16, 40);                               // brazo que sujeta
  g.fillStyle = '#c58c58';                                   // cabeza y manos
  g.beginPath(); g.arc(130, 82, 13, 0, Math.PI * 2); g.fill();
  g.fillRect(96, 136, 10, 10);
  g.fillStyle = '#3a2e22';                                   // pelo
  g.beginPath(); g.arc(130, 76, 12, Math.PI, 0); g.fill();

  // La vara al hombro con la pesca colgando de ambas puntas.
  g.strokeStyle = '#5b4426'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(58, 118); g.lineTo(206, 74); g.stroke();
  g.fillStyle = '#8fa3ad';
  for (const [px, py] of [[62, 122], [74, 130], [196, 80], [186, 90]]) {
    g.save(); g.translate(px, py); g.rotate(1.35);
    g.beginPath(); g.ellipse(0, 0, 15, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(13, 0); g.lineTo(21, -5); g.lineTo(21, 5); g.closePath(); g.fill();
    g.restore();
  }
});

/*
 * Letrero del Gato Negro, el pub-discoteque de la bajada a Playa Chica:
 * fondo rojo, el gato y las letras verdosas estilo graffiti del original.
 */
export const letreroGato = () => tex('letreroGato', 512, 128, (g, W, H) => {
  g.fillStyle = '#a81b12'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#8c130c'; g.fillRect(0, H - 26, W, 26);
  g.strokeStyle = '#2b0a06'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);

  // El gato negro sentado, de perfil.
  g.fillStyle = '#17130f';
  g.beginPath(); g.ellipse(62, 78, 26, 30, -0.15, 0, Math.PI * 2); g.fill();  // cuerpo
  g.beginPath(); g.arc(78, 40, 16, 0, Math.PI * 2); g.fill();                 // cabeza
  g.beginPath(); g.moveTo(66, 32); g.lineTo(70, 12); g.lineTo(78, 28); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(82, 28); g.lineTo(90, 10); g.lineTo(92, 30); g.closePath(); g.fill();
  g.strokeStyle = '#17130f'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(38, 96); g.quadraticCurveTo(16, 84, 22, 58); g.stroke(); // cola
  g.fillStyle = '#d8c93c';
  g.beginPath(); g.arc(74, 38, 2.6, 0, Math.PI * 2); g.fill();                // ojo

  // "gato negro" con letra gruesa desordenada, y abajo "pub · discoteque".
  g.fillStyle = '#c6d24a';
  g.font = 'italic bold 52px sans-serif';
  g.save(); g.translate(118, 62); g.rotate(-0.03);
  g.fillText('gato', 0, 0); g.restore();
  g.save(); g.translate(232, 74); g.rotate(0.04);
  g.fillText('negro', 0, 0); g.restore();
  g.strokeStyle = '#2b0a06'; g.lineWidth = 2;
  g.font = 'bold 24px sans-serif';
  g.fillStyle = '#f2ede2';
  g.fillText('pub  ·  discoteque', 150, 112);
});

// Letrero institucional de la Municipalidad.
export const letreroMuni = () => tex('letreroMuni', 512, 64, (g, W, H) => {
  g.fillStyle = '#f2efe6'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#8a8272'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
  g.fillStyle = '#243a55';
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.fillText('I. MUNICIPALIDAD DE CARTAGENA', W / 2, 42);
});

// Bandera chilena para el mástil de la Municipalidad.
export const banderaChile = () => tex('banderaChile', 128, 96, (g, W, H) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H / 2);
  g.fillStyle = '#d0342c'; g.fillRect(0, H / 2, W, H / 2);
  g.fillStyle = '#1f3f8f'; g.fillRect(0, 0, W / 3, H / 2);
  // Estrella
  g.fillStyle = '#ffffff';
  const cx = W / 6, cy = H / 4, r = 11;
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * (Math.PI * 4 / 5);
    g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
});

export const tejaRoja = () => tex('tejaRoja', 128, 128, (g, S) => {
  g.fillStyle = '#8f4a35'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 16) {
    for (let x = -8; x < S; x += 16) {
      const off = (y / 16) % 2 ? 8 : 0;
      g.fillStyle = `rgba(${140 + Math.random() * 40 | 0},${70 + Math.random() * 26 | 0},${52 + Math.random() * 20 | 0},1)`;
      g.beginPath(); g.arc(x + off + 8, y + 8, 8, Math.PI, 0); g.fill();
    }
  }
  g.strokeStyle = 'rgba(70,35,25,0.4)'; g.lineWidth = 1;
  for (let y = 0; y < S; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
}, { repeat: [3, 3] });

export const zinc = () => tex('zinc', 128, 128, (g, S) => {
  g.fillStyle = '#8d9298'; g.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 10) {
    const v = 110 + (x / 10 % 2) * 45;
    g.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    g.fillRect(x, 0, 5, S);
  }
  // Óxido
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(140,74,40,${0.08 + Math.random() * 0.3})`;
    g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, 3 + Math.random() * 14, 3 + Math.random() * 10, 0, 0, Math.PI * 2); g.fill();
  }
}, { repeat: [3, 3] });

/* ------------------------------------------------------------------ */
/* Plaza y detalles                                                    */
/* ------------------------------------------------------------------ */

export const baldosa = () => tex('baldosa', 256, 256, (g, S) => {
  g.fillStyle = '#c3b8a4'; g.fillRect(0, 0, S, S);
  const k = S / 8;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = 178 + Math.random() * 26;
    g.fillStyle = `rgb(${v | 0},${(v - 8) | 0},${(v - 26) | 0})`;
    g.fillRect(x * k + 1, y * k + 1, k - 2, k - 2);
  }
}, { repeat: [1, 1] });

export const pasto = () => tex('pasto', 128, 128, (g, S) => {
  g.fillStyle = '#4d7440'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4000; i++) {
    const v = 70 + Math.random() * 60;
    g.fillStyle = `rgba(${(v * 0.6) | 0},${(v + 26) | 0},${(v * 0.5) | 0},${Math.random() * 0.7})`;
    g.fillRect(Math.random() * S, Math.random() * S, 2, 3);
  }
}, { repeat: [4, 4] });

export const damero = () => tex('damero', 128, 128, (g, S) => {
  const n = 8, k = S / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = (x + y) % 2 ? '#ffffff' : '#16181c';
    g.fillRect(x * k, y * k, k, k);
  }
}, { repeat: [6, 1] });

// Galones de aceleración (transparente salvo las flechas).
export const turbo = () => tex('turbo', 128, 256, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  for (let k = 0; k < 3; k++) {
    const y = H - 20 - k * 78;
    g.fillStyle = k === 0 ? '#fff6b0' : '#4dffc4';
    g.beginPath();
    g.moveTo(W / 2, y - 58); g.lineTo(W - 12, y); g.lineTo(W - 12, y + 20);
    g.lineTo(W / 2, y - 38); g.lineTo(12, y + 20); g.lineTo(12, y);
    g.closePath(); g.fill();
  }
});

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const NUM_FACHADAS = 12;
export const NUM_LOCALES = 6;
