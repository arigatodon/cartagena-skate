/*
 * game.js — Bucle principal, entrada, estados y HUD.
 *
 * La física corre a paso fijo (1/120 s) desacoplada del render, para que el
 * comportamiento sea idéntico en un monitor de 60 Hz y en uno de 144 Hz.
 */

import { buildTrack } from './track.js';
import { Renderer3D } from './render3d.js';
import { Player, CHARGE_TIME, FLOW_MIN } from './player.js';
import { Musica } from './musica.js';
import { Sfx } from './audio.js';
import { FLIP_TRICKS } from './tricks.js';
import { ROSTER, DEFAULT_CHAR, getChar } from './characters.js';
import { Bot, BOT_PERFILES, standings } from './bots.js';
import {
  NORMAL, esReto, fechaHoy, fechaCorta, semillaReto,
  leerRecords, tablaDe, registrarBajada,
  MEDALLAS, OBJETIVOS, MEDALLAS_POR_CHAR, nivelPorTiempo,
  leerMedallas, logroDe, contarLogro, registrarLogro,
  leerOpciones, guardarOpciones, textoCompartir,
} from './progreso.js';
import { Grabadora, cargarFantasma, guardarFantasma } from './fantasma.js';

const FIXED_DT   = 1 / 120;
const MAX_STEPS  = 8;        // tope de subpasos por frame, evita espirales

/*
 * Cámara lenta: al cerrar un combo grande o clavar un giro limpio, el tiempo
 * de juego se frena unos 0,35 s reales. Sólo cambia CUÁNTOS pasos de física
 * se dan por cuadro, no su tamaño: la física sigue siendo determinista y el
 * cronómetro de carrera no se entera.
 */
const LENTA_DURA   = 0.35;   // s reales
const LENTA_MINIMA = 0.3;    // escala de tiempo en lo más hondo
const LENTA_PAUSA  = 2.5;    // s reales entre una cámara lenta y la siguiente

/*
 * Cuenta regresiva. La primera es completa, con barrido de cámara; al repetir
 * va corta, porque "una más" tiene que ser inmediato. Empujar justo antes del
 * ¡BAJA! da la partida perfecta; tener la tecla apretada desde antes, no.
 */
const CUENTA_LARGA   = 3.0;
const CUENTA_CORTA   = 1.4;
const PERFECTA_ANTES = 0.32;  // s antes de la partida en que hay que empujar
const PERFECTA_VEL   = 8.5;   // m/s de salida (normal: 2)

// Rebufo: hasta dónde, detrás de un rival, se siente su estela.
const REBUFO_LARGO = 16, REBUFO_CERCA = 1.5, REBUFO_ANCHO = 0.2;

const track  = buildTrack();
const player = new Player(track);
// El jugador lleva su propio enfriamiento de turbos: un rival que pasa justo
// antes por la flecha no te deja sin turbo (ver player.js).
player.enfriamientoPropio = true;
const sfx    = new Sfx();
const musica = new Musica(sfx);

/*
 * La carrera son tres. Los rivales usan la MISMA clase Player y la misma
 * física: no son fantasmas con velocidad prefijada, así que una caída los frena
 * de verdad y el marcador refleja lo que pasó.
 */
const bots = BOT_PERFILES.slice(0, 2).map(() => new Bot(new Player(track)));
const corredores = [{ player, nombre: 'Tú', esJugador: true },
                    ...bots.map(b => ({ player: b.player, bot: b, nombre: b.nombre }))];

const canvas = document.getElementById('game');

let view;
try {
  view = new Renderer3D(canvas, track);
} catch (err) {
  // Sin WebGL no hay nada que hacer, pero al menos hay que decirlo: si no, la
  // pantalla queda en negro y parece que el juego no cargó.
  document.body.innerHTML =
    '<div style="display:flex;align-items:center;justify-content:center;height:100vh;' +
    'padding:2rem;text-align:center;font:16px system-ui;color:#e8dfd0;line-height:1.6">' +
    '<div><h1 style="color:#ff7a3d">No se pudo iniciar WebGL</h1>' +
    '<p>Cartagena Skate necesita aceleración 3D en el navegador.<br>' +
    'Revisa que la aceleración por hardware esté activada.</p>' +
    `<p style="opacity:.5;font-size:.85em">${err.message}</p></div></div>`;
  throw err;
}

// Asa de depuración: permite inspeccionar escena, física y pista desde la
// consola del navegador sin instrumentar el código cada vez.
window.CS = { view, player, track, bots, corredores, musica };

const el = id => document.getElementById(id);
const ui = {
  hud: el('hud'), menu: el('menu'), pause: el('pause'), results: el('results'),
  touch: el('touch'),
  kmh: el('kmh'), speedBar: el('speedBar'), score: el('score'),
  section: el('section'), dist: el('dist'), alt: el('alt'), time: el('time'),
  comboBox: el('comboBox'), comboText: el('comboText'),
  comboVal: el('comboVal'), comboMult: el('comboMult'),
  flowBox: el('flowBox'), flowFill: el('flowFill'), rebufo: el('rebufo'), cuenta: el('cuenta'),
  verMusica: el('verMusica'),
  toasts: el('toasts'), chargeBar: el('chargeBar'), chargeFill: el('chargeFill'),
  profile: el('profile'), minimap: el('minimap'),
  rTime: el('rTime'), rScore: el('rScore'), rCombo: el('rCombo'),
  rTricks: el('rTricks'), rBoosts: el('rBoosts'), rBails: el('rBails'),
  rank: el('rank'), chars: el('chars'),
  puesto: el('puesto'), tabla: el('tabla'),
  rPuesto: el('rPuesto'),
  girar: el('giraTel'), forzar: el('forzarTactil'),
  // Progreso, reto y fantasma
  verFantasma: el('verFantasma'), difFantasma: el('difFantasma'),
  mTotal: el('mTotal'), mMax: el('mMax'), mMejor: el('mMejor'),
  retoBtn: el('retoBtn'), retoFecha: el('retoFecha'), retoInfo: el('retoInfo'),
  rTitulo: el('rTitulo'), rRecord: el('rRecord'), rComparar: el('rComparar'),
  rMedallas: el('rMedallas'), rObjetivos: el('rObjetivos'),
  compartirBtn: el('compartirBtn'),
};

let state = 'menu';   // menu | cuenta | playing | paused | finished
let lastTime = 0;
let accumulator = 0;

// Trazado en curso: NORMAL o la fecha AAAAMMDD del reto del día.
let trazado = NORMAL;
let opciones = leerOpciones();

// Fantasma: el que se reproduce (tu mejor bajada) y el que se está grabando.
let fantasma = null;
const grabadora = new Grabadora();

// Lo que se junta durante la bajada para las medallas y el texto de compartir.
let multMax = 0;          // mayor multiplicador COBRADO (un combo perdido no vale)
let peorPuesto = 1;       // para la remontada "3º→1º"
let ultimoResultado = null;

let lenta = 0, lentaPausa = 0;

let cuenta = 0, cuentaTotal = 1, cuentaTexto = '';
let empujoEn = -1;        // cuánto faltaba cuando se apretó empujar
let yaPartio = false;     // la cuenta larga se muestra una sola vez

// Para la consola: qué trazado se corre, el fantasma cargado y la grabación.
Object.defineProperties(window.CS, {
  estado:    { get: () => state },
  trazado:   { get: () => trazado },
  fantasma:  { get: () => fantasma },
  grabadora: { get: () => grabadora },
});

/* ------------------------------------------------------------------ */
/* Lienzo                                                              */
/* ------------------------------------------------------------------ */

// El renderizador 3D maneja su propio tamaño de buffer y pixel ratio.
window.addEventListener('resize', () => view.resize());

/* ------------------------------------------------------------------ */
/* Entrada                                                             */
/* ------------------------------------------------------------------ */

const held = new Set();
const justPressed = new Set();

const TRICK_KEYS = {};
for (const [id, t] of Object.entries(FLIP_TRICKS)) TRICK_KEYS[t.key] = id;

function normKey(e) {
  if (e.key === ' ' || e.code === 'Space') return ' ';
  if (e.key === 'Shift') return 'shift';
  if (e.key === 'Control') return 'ctrl';
  if (e.key.startsWith('Arrow')) return e.key;
  return e.key.toLowerCase();
}

window.addEventListener('keydown', e => {
  const k = normKey(e);
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
  if (!held.has(k)) justPressed.add(k);
  held.add(k);

  if (k === 'r') restart();
  if (k === 'm') { sfx.setMuted(sfx.enabled); toast(sfx.enabled ? 'Sonido' : 'Silencio', 'good'); }
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'n') ponerMusica(musica.alternar());
  // Desde el menú o los resultados, Enter baja: no hay que ir a buscar el mouse.
  if (k === 'enter' && !e.repeat && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SUMMARY') {
    if (state === 'menu') start(NORMAL);
    else if (state === 'finished') start();
  }
});

window.addEventListener('keyup', e => held.delete(normKey(e)));
window.addEventListener('blur', () => { held.clear(); punteros.clear(); 
  for (const b of document.querySelectorAll('#touch .activo')) b.classList.remove('activo'); });

/* ------------------------------------------------------------------ */
/* Controles táctiles                                                  */
/* ------------------------------------------------------------------ */

/*
 * Los botones alimentan el MISMO conjunto `held` que el teclado, y su
 * `data-key` ya viene normalizado: no hay una segunda tabla de traducción que
 * se pueda desincronizar. (La versión anterior no traducía "Control" a "ctrl",
 * así que el tuck no existía en celular.)
 *
 * Se capturan por puntero individual —no con :active— porque con dos pulgares
 * a la vez el navegador reparte los eventos de forma poco fiable: hay que
 * seguir cada pointerId y soltar sólo el suyo.
 */
/*
 * Se sigue cada dedo por su pointerId. La pulsación se toma en el botón, pero
 * el soltar se escucha en la VENTANA: si el dedo se desliza fuera del botón
 * antes de levantarlo, la tecla igual se libera y no queda trabada.
 *
 * Nada de setPointerCapture: al capturar el segundo dedo el navegador dispara
 * `lostpointercapture` del primero, y usar ese evento como "soltar" hacía que
 * un dedo cancelara al otro. Con dos pulgares —girar y saltar a la vez— el
 * juego se volvía injugable.
 */
const punteros = new Map();          // pointerId -> { k, btn }

function soltar(id) {
  const p = punteros.get(id);
  if (!p) return;
  punteros.delete(id);
  // Sólo se libera la tecla si ningún otro dedo la sigue pisando.
  const sigue = [...punteros.values()].some(o => o.k === p.k);
  if (!sigue) held.delete(p.k);
  p.btn.classList.remove('activo');
}

for (const btn of document.querySelectorAll('#touch .tbtn')) {
  const k = btn.dataset.key;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    punteros.set(e.pointerId, { k, btn });
    if (!held.has(k)) justPressed.add(k);
    held.add(k);
    btn.classList.add('activo');
  });
  // Un menú contextual por pulsación larga interrumpe la partida.
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
for (const ev of ['pointerup', 'pointercancel']) {
  window.addEventListener(ev, e => soltar(e.pointerId));
}

/*
 * Cuándo mostrarlos. `pointer: coarse` acierta en casi todos los teléfonos,
 * pero falla en híbridos y en algunos navegadores de escritorio con pantalla
 * táctil, así que hay tres caminos: la detección, el primer toque real sobre
 * el juego, y una casilla en el menú.
 */
let tactil = window.matchMedia('(pointer: coarse)').matches ||
             navigator.maxTouchPoints > 0;
try { if (localStorage.getItem('cs.tactil') === '1') tactil = true; } catch { /* sin persistencia */ }

function aplicarTactil() {
  const mostrar = tactil && state !== 'menu';
  ui.touch.classList.toggle('hidden', !mostrar);
  // La clase en <body> permite al CSS reacomodar el HUD alrededor de los
  // botones (el minimapa comparte esquina con el OLLIE).
  document.body.classList.toggle('tactil', tactil);
  if (ui.forzar) ui.forzar.checked = tactil;
  revisarOrientacion();
}

// Si alguien toca la pantalla, es táctil: no hace falta más detección.
window.addEventListener('touchstart', () => {
  if (!tactil) { tactil = true; aplicarTactil(); }
}, { passive: true, once: true });

/*
 * En vertical no caben los dos pulgares y la pista a la vez, así que se pide
 * girar el teléfono en vez de entregar una pantalla injugable.
 */
function revisarOrientacion() {
  const vertical = tactil && window.innerHeight > window.innerWidth;
  ui.girar.classList.toggle('hidden', !vertical);
}
window.addEventListener('orientationchange', () => setTimeout(revisarOrientacion, 150));
window.addEventListener('resize', revisarOrientacion);

function readInput() {
  const left  = held.has('ArrowLeft')  || held.has('a');
  const right = held.has('ArrowRight') || held.has('d');
  const tricks = {};
  for (const [key, id] of Object.entries(TRICK_KEYS)) tricks[id] = justPressed.has(key);

  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    push:  held.has('ArrowUp')   || held.has('w'),
    brake: held.has('ArrowDown') || held.has('s'),
    tuck:  held.has('ctrl'),
    jump:  held.has(' '),
    drift: held.has('shift'),
    grind: held.has('shift'),
    flow:  held.has('f'),
    spin:  (held.has('e') ? 1 : 0) - (held.has('q') ? 1 : 0),
    tricks,
  };
}

/* ------------------------------------------------------------------ */
/* Estados                                                             */
/* ------------------------------------------------------------------ */

/*
 * Arranca una bajada. `modo` es NORMAL o la fecha del reto; sin argumento
 * repite el trazado actual (el "Otra vez" y la tecla R).
 */
function start(modo = trazado) {
  sfx.init();
  musica.init();
  sfx.resume();
  trazado = modo;
  // El reto cambia rampas, turbos y obstáculos; la bajada normal recupera los
  // suyos tal cual. Sólo se rehacen las mallas si el trazado cambió.
  if (track.usarTrazado(esReto(trazado) ? semillaReto(trazado) : null)) view.reconstruirProps();
  for (const c of corredores) c.player.reset();
  fantasma = opciones.fantasma ? cargarFantasma(trazado, track.firma) : null;
  repartirRivales();
  view.reset();
  grabadora.reset(player);
  multMax = 0;
  peorPuesto = 1;
  lenta = lentaPausa = 0;
  ui.toasts.innerHTML = '';
  ui.tabla.innerHTML = '';
  ui.difFantasma.classList.add('hidden');
  ui.menu.classList.add('hidden');
  ui.results.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  // El orden importa: aplicarTactil() consulta `state`, así que va DESPUÉS de
  // marcar la partida como en curso.
  state = 'cuenta';
  cuenta = cuentaTotal = yaPartio ? CUENTA_CORTA : CUENTA_LARGA;
  yaPartio = true;
  cuentaTexto = '';
  empujoEn = -1;
  justPressed.clear();
  el('startBtn').blur();
  updateHud(true);
  aplicarTactil();
  lastTime = performance.now();
  accumulator = 0;
  if (esReto(trazado)) toast(`Reto del día ${fechaCorta(trazado)}`, 'big');
}

// Un cuadro de la cuenta regresiva; al llegar a cero, parte la carrera.
function avanzarCuenta(dt) {
  if (justPressed.has('ArrowUp') || justPressed.has('w')) empujoEn = cuenta;
  cuenta -= dt;
  if (cuenta > 0) {
    const txt = cuentaTotal === CUENTA_LARGA ? String(Math.ceil(cuenta)) : '¿Listo?';
    if (txt !== cuentaTexto) { mostrarCuenta(txt); sfx.cuenta(false); }
    return;
  }
  state = 'playing';
  mostrarCuenta('¡BAJA!', true);
  sfx.cuenta(true);
  if (empujoEn >= 0 && empujoEn <= PERFECTA_ANTES) {
    player.speed = PERFECTA_VEL;
    player.sumarFlow(20);
    view.golpe = 1;
    toast('¡Partida perfecta!', 'big');
  }
}

function mostrarCuenta(txt, fuera = false) {
  cuentaTexto = txt;
  ui.cuenta.textContent = txt;
  ui.cuenta.className = '';
  void ui.cuenta.offsetWidth;               // reinicia la animación
  ui.cuenta.className = fuera ? 'fuera' : 'late';
}

function ponerMusica(on) {
  musica.activa = on;
  opciones = { ...opciones, musica: on };
  guardarOpciones(opciones);
  if (ui.verMusica) ui.verMusica.checked = on;
}

function restart() {
  if (state === 'menu') return;
  start();
}

// Vuelve al menú con los corredores en la largada, de fondo.
function volverAlMenu() {
  state = 'menu';
  ui.cuenta.className = 'hidden';
  for (const c of corredores) c.player.reset();
  fantasma = null;
  repartirRivales();
  view.reset();
  ui.results.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.hud.classList.add('hidden');
  ui.menu.classList.remove('hidden');
  pintarSelector();
  pintarProgreso();
  aplicarTactil();
}

function togglePause() {
  if (state === 'playing') {
    state = 'paused';
    ui.pause.classList.remove('hidden');
  } else if (state === 'paused') {
    state = 'playing';
    ui.pause.classList.add('hidden');
    lastTime = performance.now();
  }
}

ui.forzar?.addEventListener('change', e => {
  tactil = e.target.checked;
  try { localStorage.setItem('cs.tactil', tactil ? '1' : '0'); } catch { /* sin persistencia */ }
  aplicarTactil();
});

ui.verMusica?.addEventListener('change', e => ponerMusica(e.target.checked));
musica.activa = opciones.musica;

ui.verFantasma?.addEventListener('change', e => {
  opciones = { ...opciones, fantasma: e.target.checked };
  guardarOpciones(opciones);
});

// Ojo: los listeners reciben el evento como primer argumento; hay que
// envolverlos para que no llegue a start() como si fuera el trazado.
el('startBtn').addEventListener('click', () => start(NORMAL));
ui.retoBtn.addEventListener('click', () => start(fechaHoy()));
el('againBtn').addEventListener('click', () => start());
el('resumeBtn').addEventListener('click', togglePause);
el('restartBtn2').addEventListener('click', () => start());
el('menuBtn').addEventListener('click', volverAlMenu);
el('menuBtn2').addEventListener('click', volverAlMenu);
ui.compartirBtn.addEventListener('click', compartir);


/* ------------------------------------------------------------------ */
/* Rivales                                                             */
/* ------------------------------------------------------------------ */

/*
 * Da a cada rival un personaje distinto del tuyo (para poder distinguirlos de
 * un vistazo), un carril propio para que no bajen los tres pegados, y le pasa
 * las estadísticas de ese personaje: si te toca El Meteoro al lado, salta más
 * que tú de verdad.
 */
function repartirRivales() {
  const libres = ROSTER.filter(c => c.id !== personaje);
  bots.forEach((b, i) => {
    const perfil = BOT_PERFILES[i];
    const ch = libres[(i * 2 + 1) % libres.length];
    b.hab = perfil.habilidad;
    b.nombre = ch.nombre;
    b.charId = ch.id;
    b.carril = i === 0 ? -0.45 : 0.45;
    // Largan uno al lado del otro: los tres en x = 0 salían encimados.
    b.player.playerX = b.carril;
    b.player.setStats(ch.stats);
    corredores[i + 1].nombre = ch.nombre;
  });
  // El fantasma va al final de la lista: no es un corredor de la carrera (no
  // entra a la tabla de posiciones), sólo un dibujo más.
  const defs = [{ charId: personaje }, ...bots.map(b => ({ charId: b.charId }))];
  if (fantasma) defs.push({ charId: fantasma.charId, fantasma: true });
  view.setRacers(defs);
}

/* ------------------------------------------------------------------ */
/* Selección de personaje                                              */
/* ------------------------------------------------------------------ */

// Se recuerda entre sesiones; si el almacenamiento está bloqueado (modo
// incógnito, permisos), se sigue igual con el personaje por defecto.
function cargarPersonaje() {
  try { return localStorage.getItem('cs.personaje') || DEFAULT_CHAR; }
  catch { return DEFAULT_CHAR; }
}
let personaje = cargarPersonaje();

// Ícono de medalla hecho con CSS (los emoji de medalla no están en todas las
// fuentes de celular). `nivel` 0..3: vacía, bronce, plata, oro.
const iconoMedalla = nivel =>
  `<i class="med ${nivel ? MEDALLAS[nivel - 1].id : 'vacia'}" aria-hidden="true"></i>`;

function pintarSelector() {
  ui.chars.innerHTML = '';
  const med = leerMedallas();
  const rec = leerRecords();
  for (const c of ROSTER) {
    const b = document.createElement('button');
    b.className = 'char';
    b.type = 'button';
    b.setAttribute('aria-pressed', String(c.id === personaje));
    const logro = logroDe(med, NORMAL, c.id);
    const mejor = rec.normal.chars[c.id]?.tiempo;
    const hex = v => '#' + v.toString(16).padStart(6, '0');
    b.innerHTML =
      `<span class="avatar">
         <i class="cabeza" style="background:${hex(c.mascara ? c.torso : c.piel)}"></i>
         <i class="cuerpo" style="background:${hex(c.torso)}"></i>
         <i class="patas"  style="background:${hex(c.piernas)}"></i>
         <i class="tabla"  style="background:${hex(c.lija)}"></i>
       </span>
       <span class="char-info">
         <span class="char-nom">${c.nombre}</span>
         <span class="char-desc">${c.desc}</span>
         <span class="char-stats">
           <span>VEL <b>${c.stats.velocidad.toFixed(2)}</b></span>
           <span>GIRO <b>${c.stats.giro.toFixed(2)}</b></span>
           <span>SALTO <b>${c.stats.salto.toFixed(2)}</b></span>
         </span>
         <span class="char-med" title="Medallas de tiempo y objetivos con este personaje">
           ${iconoMedalla(logro.nivel)}<b>${contarLogro(logro)}</b>/${MEDALLAS_POR_CHAR}
           ${mejor ? `<span class="char-rec">· ${fmtTime(mejor)}</span>` : ''}
         </span>
       </span>`;
    b.addEventListener('click', () => elegirPersonaje(c.id));
    ui.chars.appendChild(b);
  }
}

function elegirPersonaje(id) {
  personaje = id;
  try { localStorage.setItem('cs.personaje', id); } catch { /* sin persistencia */ }
  pintarSelector();
  player.setStats(getChar(id).stats);
  repartirRivales();
}

/*
 * Resumen del menú: medallas totales (la meta de largo plazo), tu mejor tiempo
 * en la bajada normal y cómo vas en el reto de hoy.
 */
function pintarProgreso() {
  const med = leerMedallas();
  const rec = leerRecords();
  let total = 0;
  for (const c of ROSTER) total += contarLogro(logroDe(med, NORMAL, c.id));
  ui.mTotal.textContent = total;
  ui.mMax.textContent = ROSTER.length * MEDALLAS_POR_CHAR;

  const g = rec.normal.global;
  ui.mMejor.textContent = g.tiempo
    ? `Tu mejor: ${fmtTime(g.tiempo)} con ${getChar(g.charTiempo).nombre}`
    : 'Todavía sin tiempo: ¡baja!';

  const hoy = fechaHoy();
  ui.retoFecha.textContent = fechaCorta(hoy);
  const r = rec.retos[hoy]?.global;
  const lr = logroDe(med, hoy);
  ui.retoInfo.innerHTML = r?.tiempo
    ? `Reto de hoy: ${iconoMedalla(lr.nivel)} ${fmtTime(r.tiempo)}${r.puesto ? ` · ${r.puesto}º` : ''} · ¿lo mejoras?`
    : 'Reto del día: rampas, turbos y obstáculos nuevos cada día, con récord y fantasma propios.';
  if (ui.verFantasma) ui.verFantasma.checked = opciones.fantasma;
  if (ui.verMusica) ui.verMusica.checked = opciones.musica;
}

pintarSelector();
elegirPersonaje(personaje);
pintarProgreso();
aplicarTactil();

/* ------------------------------------------------------------------ */
/* Avisos                                                              */
/* ------------------------------------------------------------------ */

function camaraLenta() {
  if (lentaPausa > 0) return;
  lenta = LENTA_DURA;
  lentaPausa = LENTA_PAUSA;
}

function toast(text, cls = '') {
  const d = document.createElement('div');
  d.className = `toast ${cls}`;
  d.textContent = text;
  ui.toasts.appendChild(d);
  setTimeout(() => d.remove(), 1500);
  // Nunca dejar más de 6 avisos vivos: en un combo largo se apilan rápido.
  while (ui.toasts.children.length > 6) ui.toasts.firstChild.remove();
}

function handleEvents() {
  for (const ev of player.drainEvents()) {
    switch (ev.type) {
      case 'jump':      sfx.jump(); break;
      case 'kicker':    sfx.jump(); toast('¡Rampa!', 'good'); break;
      case 'land':
        sfx.land();
        view.polvo(ev.hard ? 1 : 0.4);
        if (ev.limpio) camaraLenta();
        break;
      case 'trick':     sfx.pop(); toast(ev.name, 'good'); break;
      case 'boost':     sfx.boost(); view.golpe = 0.6; toast('TURBO', 'big'); break;
      case 'rozada':    sfx.roce(); toast('¡Raspando!  +75', 'neon'); break;
      case 'flowListo': sfx.pop(); toast(tactil ? 'FLOW listo' : 'FLOW listo — F', 'neon'); break;
      case 'flowInicio': sfx.flow(); view.golpe = 1; toast('¡FLOW!', 'neon grande'); break;
      case 'bump':      sfx.bump(); toast('¡Bache!', 'bad'); break;
      case 'grindStart':sfx.pop(); toast(`${ev.name} — ${ev.rail}`, 'good'); break;
      case 'bail':      sfx.bail(); view.polvo(0.8); toast(ev.reason, 'bad'); break;
      case 'comboLost': toast(`−${ev.points} pts`, 'bad'); break;
      case 'combo':
        sfx.combo(ev.parts);
        toast(`${ev.text}  +${ev.points}`, ev.points > 600 ? 'big' : 'good');
        multMax = Math.max(multMax, ev.multiplier);
        // Combo grande: cinco maniobras encadenadas (x3) o un grind largo.
        if (ev.multiplier >= 3 || ev.points >= 1500) camaraLenta();
        break;
      case 'finish':
        sfx.finish();
        showResults(ev);
        break;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Resultados                                                          */
/* ------------------------------------------------------------------ */

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

// Diferencia de tiempo con signo: "−1.2 s" (mejor) o "+0.8 s" (peor). Bajo
// la décima se muestran centésimas: un récord por un par de pasos de física
// no puede decir "±0.0".
function fmtDif(d) {
  const abs = Math.abs(d);
  if (abs < 0.005) return '±0.0 s';
  return `${d < 0 ? '−' : '+'}${abs.toFixed(abs < 0.1 ? 2 : 1)} s`;
}

const CAMPO_NOMBRE = { tiempo: 'tiempo', puntaje: 'puntaje', combo: 'combo', puesto: 'puesto' };

function showResults(ev) {
  state = 'finished';
  // Puesto congelado en el momento de cruzar: los rivales siguen bajando.
  const orden = standings(corredores);
  const mio = orden.find(c => c.esJugador);
  const totalTurbos = track.totalTurbos;
  const turbos = player.turbosTomados;
  const reto = esReto(trazado);
  const yo = getChar(personaje);

  // --- Récords ----------------------------------------------------------
  const marca = { tiempo: ev.time, puntaje: ev.score, combo: player.bestCombo, puesto: mio.puesto };
  const rec = registrarBajada(trazado, personaje, marca);

  // --- Medallas y objetivos ---------------------------------------------
  const nivel = nivelPorTiempo(ev.time);
  const resumen = { caidas: ev.bails, multMax, turbos, totalTurbos };
  const cumplidos = OBJETIVOS.filter(o => o.cumple(resumen)).map(o => o.id);
  const logro = registrarLogro(trazado, personaje, nivel, cumplidos);

  // --- Fantasma: se guarda si es la mejor bajada de este trazado ----------
  // Se compara contra el fantasma guardado y no contra los récords: si alguna
  // vez no se pudo guardar (almacenamiento lleno), el próximo buen tiempo lo
  // repone.
  const previo = cargarFantasma(trazado, track.firma);
  let fantasmaNuevo = false;
  if (!previo || ev.time < previo.tiempo) {
    fantasmaNuevo = guardarFantasma(trazado, track.firma, personaje, grabadora) > 0;
  }

  // --- Pantalla ------------------------------------------------------------
  ui.rTitulo.textContent = reto ? `Reto del día · ${fechaCorta(trazado)}` : '¡Llegaste a Playa Chica!';
  ui.rPuesto.textContent = mio.puesto + 'º de 3';
  ui.rPuesto.className = 'rpuesto p' + mio.puesto;

  // Récords que cuentan: superar una marca que YA existía. La primera bajada
  // con un personaje no es récord de nada, salvo que le gane a los otros.
  const campos = Object.keys(rec.nuevos).filter(c =>
    rec.nuevos[c] === 'global' ? Object.keys(rec.antesGlobal).length > 0 : !rec.primera);
  // Insignia junto a cada valor que es récord: dorada si es lo mejor de todos
  // tus personajes, celeste si es lo mejor con éste.
  const insignia = campo => campos.includes(campo)
    ? ` <i class="rec ${rec.nuevos[campo]}">récord</i>` : '';
  ui.rTime.innerHTML    = fmtTime(ev.time) + insignia('tiempo');
  ui.rScore.innerHTML   = ev.score.toLocaleString('es-CL') + insignia('puntaje');
  ui.rCombo.innerHTML   = player.bestCombo.toLocaleString('es-CL') + insignia('combo');
  ui.rTricks.textContent = ev.tricks;
  ui.rBoosts.textContent = `${turbos} / ${totalTurbos}`;
  ui.rBails.textContent  = ev.bails;

  ui.rRecord.classList.toggle('hidden', campos.length === 0);
  ui.rRecord.innerHTML = `¡NUEVO RÉCORD!<small>${campos.map(c => CAMPO_NOMBRE[c]).join(' · ')}</small>`;

  // Comparación con tu mejor marca anterior.
  const lineas = [];
  if (rec.primera) {
    lineas.push(`Primera bajada con ${yo.nombre}${reto ? ' en el reto de hoy' : ''}.`);
  } else {
    const d = ev.time - rec.antesChar.tiempo;
    lineas.push(`Tu mejor con ${yo.nombre}: ${fmtTime(rec.antesChar.tiempo)} ` +
      `<b class="${d < 0 ? 'mejor' : 'peor'}">${fmtDif(d)}</b>`);
  }
  const ag = rec.antesGlobal;
  if (ag.tiempo && ag.charTiempo && ag.charTiempo !== personaje) {
    const d = ev.time - ag.tiempo;
    lineas.push(`Mejor de todos: ${fmtTime(ag.tiempo)} (${getChar(ag.charTiempo).nombre}) ` +
      `<b class="${d < 0 ? 'mejor' : 'peor'}">${fmtDif(d)}</b>`);
  }
  if (fantasmaNuevo) lineas.push('Tu fantasma ahora es esta bajada.');
  if (!rec.guardado) lineas.push('<small>No se pudo guardar el récord en este navegador.</small>');
  ui.rComparar.innerHTML = lineas.join('<br>');

  // Medallas de tiempo: las ganadas se encienden, la recién conseguida brilla.
  ui.rMedallas.innerHTML = MEDALLAS.map((m, i) => {
    const gana = nivel > i;
    const nueva = gana && i >= logro.antes.nivel;
    return `<div class="medalla ${m.id} ${gana ? 'ganada' : ''} ${nueva ? 'nueva' : ''}">
        ${iconoMedalla(i + 1)}<span>${m.nombre}</span><small>${fmtTime(m.tiempo)}</small>
      </div>`;
  }).join('');

  ui.rObjetivos.innerHTML = OBJETIVOS.map(o => {
    const ok = cumplidos.includes(o.id);
    const nuevo = logro.objNuevos.includes(o.id);
    const extra = o.id === 'turbos' ? ` (${turbos}/${totalTurbos})`
                : o.id === 'combo' && multMax > 1 ? ` (x${multMax.toFixed(1)})`
                : o.id === 'limpio' && ev.bails ? ` (${ev.bails} ${ev.bails === 1 ? 'caída' : 'caídas'})` : '';
    return `<li class="${ok ? 'ok' : ''} ${nuevo ? 'nuevo' : ''}">
        <i aria-hidden="true">${ok ? '✓' : '✕'}</i>${o.nombre}${extra}${nuevo ? ' <em>¡nuevo!</em>' : ''}</li>`;
  }).join('');

  // Umbrales calibrados contra corridas simuladas: un piloto que sólo esquiva
  // y busca turbos saca ~10.000; sumándole 360s en cada rampa, ~19.000.
  const s = ev.score;
  ui.rank.textContent =
      s > 45000 ? '★★★  Leyenda del Chiflón'
    : s > 25000 ? '★★☆  Crack de la Costanera'
    : s > 12000 ? '★☆☆  Firme el descenso'
    : s >  5000 ? 'Te faltó calle'
    :             'Bajaste... a duras penas';

  // Compartir sólo en el reto: es el que tiene sentido comparar entre amigos,
  // porque todos bajan el mismo trazado ese día.
  ultimoResultado = { fecha: trazado, tiempo: fmtTime(ev.time), peorPuesto: Math.max(peorPuesto, mio.puesto),
                      puesto: mio.puesto, multMax };
  ui.compartirBtn.classList.toggle('hidden', !reto);
  ui.compartirBtn.textContent = 'Compartir';

  ui.difFantasma.classList.add('hidden');
  ui.results.classList.remove('hidden');
  ui.touch.classList.add('hidden');
  ui.girar.classList.add('hidden');
}

/*
 * Copia el resultado del reto al portapapeles. navigator.clipboard sólo existe
 * en contexto seguro (https o localhost) y algunos navegadores lo niegan sin
 * permiso; de ahí el camino viejo con execCommand y, si todo falla, un cuadro
 * con el texto para copiarlo a mano.
 */
async function compartir() {
  if (!ultimoResultado) return;
  const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
  const texto = textoCompartir({ ...ultimoResultado, url });
  let ok = false;
  try { await navigator.clipboard.writeText(texto); ok = true; } catch { /* sigue abajo */ }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch { ok = false; }
  }
  if (!ok) window.prompt('Copia tu resultado:', texto);
  ui.compartirBtn.textContent = ok ? '¡Copiado!' : 'Compartir';
  if (ok) setTimeout(() => { ui.compartirBtn.textContent = 'Compartir'; }, 2000);
}

/* ------------------------------------------------------------------ */
/* Perfil de elevación                                                 */
/* ------------------------------------------------------------------ */

// El perfil es estático: se dibuja una vez a un lienzo fuera de pantalla y
// cada frame sólo se compone encima el marcador de posición.
const profileBg = document.createElement('canvas');
function buildProfile() {
  const w = ui.profile.width, h = ui.profile.height;
  profileBg.width = w; profileBg.height = h;
  const c = profileBg.getContext('2d');

  const elev = track.elevation;
  let lo = Infinity, hi = -Infinity;
  for (const e of elev) { if (e < lo) lo = e; if (e > hi) hi = e; }
  const yAt = e => h - 4 - ((e - lo) / (hi - lo)) * (h - 10);

  c.beginPath();
  c.moveTo(0, h);
  for (let i = 0; i < elev.length; i++) {
    c.lineTo((i / (elev.length - 1)) * w, yAt(elev[i]));
  }
  c.lineTo(w, h);
  c.closePath();
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(47,185,160,0.42)');
  g.addColorStop(1, 'rgba(47,185,160,0.05)');
  c.fillStyle = g;
  c.fill();

  c.strokeStyle = 'rgba(47,185,160,0.95)';
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 0; i < elev.length; i++) {
    const x = (i / (elev.length - 1)) * w, y = yAt(elev[i]);
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.stroke();

  // Marcas de los tramos con nombre.
  c.strokeStyle = 'rgba(255,255,255,0.18)';
  c.lineWidth = 1;
  for (const s of track.sections) {
    if (s.from === 0) continue;
    const x = Math.round((s.from / track.total) * w) + 0.5;
    c.beginPath(); c.moveTo(x, 2); c.lineTo(x, h); c.stroke();
  }
  profileBg.yAt = yAt;
}

function drawProfile() {
  const c = ui.profile.getContext('2d');
  const w = ui.profile.width, h = ui.profile.height;
  c.clearRect(0, 0, w, h);
  c.drawImage(profileBg, 0, 0);

  const t = Math.min(1, player.position / track.total);
  const x = t * w;
  c.fillStyle = 'rgba(255,209,102,0.20)';
  c.fillRect(0, 0, x, h);
  c.strokeStyle = '#ffd166';
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();

  const idx = Math.min(track.elevation.length - 1, Math.floor(player.position / track.segLength));
  c.fillStyle = '#ffd166';
  c.beginPath();
  c.arc(x, profileBg.yAt(track.elevation[idx]), 3.5, 0, Math.PI * 2);
  c.fill();
}

/* ------------------------------------------------------------------ */
/* Minimapa                                                            */
/* ------------------------------------------------------------------ */

const mapBg = document.createElement('canvas');
let mapFit = null;

function buildMinimap() {
  const w = ui.minimap.width, h = ui.minimap.height;
  mapBg.width = w; mapBg.height = h;
  const c = mapBg.getContext('2d');
  const pad = 14;

  const pts = track.path;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
  }
  // Escala única en ambos ejes para no deformar el trazado real.
  const s = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
  const ox = (w - (maxX - minX) * s) / 2 - minX * s;
  const oy = (h - (maxZ - minZ) * s) / 2 - minZ * s;
  // z apunta al SUR (ver track.js), y la pantalla crece hacia abajo: la z
  // entra directa y el norte queda arriba sin invertir nada.
  mapFit = { s, ox, oy, toXY: p => [p.x * s + ox, oy + p.z * s] };

  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 2.5;
  c.lineJoin = 'round';
  c.beginPath();
  pts.forEach((p, i) => { const [x, y] = mapFit.toXY(p); i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.stroke();

  const [sx, sy] = mapFit.toXY(pts[0]);
  const [fx, fy] = mapFit.toXY(pts[pts.length - 1]);
  c.fillStyle = '#2fb9a0';
  c.beginPath(); c.arc(sx, sy, 4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ff7a3d';
  c.beginPath(); c.arc(fx, fy, 4, 0, Math.PI * 2); c.fill();

  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.font = '9px system-ui, sans-serif';
  c.fillText('SALIDA', sx - 12, sy + 15);
  c.fillText('META', fx - 10, fy - 8);
  c.fillText('N ↑', w - 22, 14);
}

function drawMinimap() {
  const c = ui.minimap.getContext('2d');
  c.clearRect(0, 0, ui.minimap.width, ui.minimap.height);
  c.drawImage(mapBg, 0, 0);

  const i = Math.min(track.path.length - 1, Math.floor(player.position / track.segLength));
  const [x, y] = mapFit.toXY(track.path[i]);
  c.fillStyle = '#ffd166';
  c.strokeStyle = '#0e1418';
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
}

/* ------------------------------------------------------------------ */
/* HUD                                                                 */
/* ------------------------------------------------------------------ */

// El mapa, el perfil y la tabla no cambian a ojo entre dos cuadros: se pintan
// diez veces por segundo. Rehacer el HTML de la tabla en cada cuadro obligaba al
// navegador a recalcular el diseño sesenta veces por segundo.
let hudLento = 0;
let flowMostrado = -1;
function updateHud(todo = false) {
  ui.kmh.textContent = Math.round(player.kmh);
  ui.speedBar.style.width = `${player.speedRatio * 100}%`;
  ui.score.textContent = player.score.toLocaleString('es-CL');

  const seg = player.segmentAt(player.position);
  ui.section.textContent = esReto(trazado) ? `Reto ${fechaCorta(trazado)} · ${seg.section}` : seg.section;
  ui.dist.textContent = `${Math.round(player.position)} / ${Math.round(track.total)} m`;
  ui.alt.textContent = `${Math.round(seg.p1.world.y)} m s.n.m.`;
  ui.time.textContent = fmtTime(player.time);

  const combo = player.combo;
  if (combo.active && combo.total > 0) {
    ui.comboBox.classList.remove('hidden');
    ui.comboText.textContent = combo.describe();
    ui.comboVal.textContent = combo.total.toLocaleString('es-CL');
    ui.comboMult.textContent = `x${combo.multiplier.toFixed(1)}`;
  } else {
    ui.comboBox.classList.add('hidden');
  }

  if (player.charge > 0) {
    ui.chargeBar.classList.remove('hidden');
    ui.chargeFill.style.width = `${(player.charge / CHARGE_TIME) * 100}%`;
  } else {
    ui.chargeBar.classList.add('hidden');
  }

  const f = Math.round(player.flow);
  if (f !== flowMostrado) { flowMostrado = f; ui.flowFill.style.transform = `scaleX(${f / 100})`; }
  ui.flowBox.classList.toggle('listo', !player.flowActivo && player.flow >= FLOW_MIN);
  ui.flowBox.classList.toggle('activo', player.flowActivo);
  ui.rebufo.classList.toggle('on', player.rebufo > 0.35);

  const ahora = performance.now();
  if (!todo && ahora - hudLento < 100) return;
  hudLento = ahora;
  drawTabla();
  drawProfile();
  drawMinimap();
  drawDifFantasma();
}

/*
 * Diferencia en vivo contra el fantasma: cuánto antes (−) o después (+) que tu
 * mejor bajada pasas por este mismo metro. Comparar por metro y no por tiempo
 * es lo que la hace legible: dice exactamente cuánto vas ganando.
 */
let difMostrada = '';
function drawDifFantasma() {
  if (!fantasma || player.position < 20) {
    if (difMostrada) { ui.difFantasma.classList.add('hidden'); difMostrada = ''; }
    return;
  }
  const d = player.time - fantasma.tiempoEnPosicion(player.position);
  // En vivo, siempre con una décima: con centésimas el número tirita.
  const txt = Math.abs(d) < 0.05 ? '±0.0 s' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)} s`;
  if (txt === difMostrada) return;            // no tocar el DOM si no cambió
  difMostrada = txt;
  ui.difFantasma.textContent = txt;
  ui.difFantasma.className = 'dif ' + (d < 0 ? 'mejor' : 'peor');
}

/*
 * Tabla de posiciones. La diferencia va en metros contra el líder, que es más
 * legible que un tiempo cuando los tres van pegados en una bajada corta.
 */
function drawTabla() {
  const orden = standings(corredores);
  const mio = orden.find(c => c.esJugador);
  // El peor puesto se mide pasada la largada: al partir los tres van empatados.
  if (player.time > 3 && !player.finished) peorPuesto = Math.max(peorPuesto, mio.puesto);
  ui.puesto.textContent = mio.puesto + 'º';
  ui.puesto.className = 'puesto p' + mio.puesto;

  ui.tabla.innerHTML = orden.map(c =>
    `<li class="${c.esJugador ? 'yo' : ''}">
       <b>${c.puesto}</b>
       <span>${c.nombre}</span>
       <em>${c.player.finished ? 'meta' : c.gap < 1 ? '—' : '−' + Math.round(c.gap) + ' m'}</em>
     </li>`).join('');
}

/*
 * Relaciones entre corredores, en cada paso de física: tu rebufo, y si cada
 * rival va lo bastante atrás como para gastar su Flow.
 */
function relaciones(dt) {
  let estela = 0;
  for (const b of bots) {
    const dz = b.player.position - player.position;
    if (dz > REBUFO_CERCA && dz < REBUFO_LARGO &&
        Math.abs(b.player.playerX - player.playerX) < REBUFO_ANCHO) estela = 1;
    b.apurado = dz < -12;
  }
  if (player.airborne || player.bailing) estela = 0;
  player.rebufo += (estela - player.rebufo) * Math.min(1, dt * 4);
  if (player.rebufo > 0.35) player.sumarFlow(8 * dt);
}

/* ------------------------------------------------------------------ */
/* Bucle                                                               */
/* ------------------------------------------------------------------ */

// Instantánea de un corredor para el renderizador.
function estadoDe(p, shake) {
  return {
    position: p.position,
    playerX: p.playerX,
    airY: p.airY,
    grindY: p.grindY,
    lean: p.lean + p.driftAngle * 0.7,
    spin: p.spin,
    flip: p.flip,
    crouch: p.crouch,
    grinding: p.grinding,
    bailing: p.bailing,
    airborne: p.airborne,
    pushing: p.pushing,
    flow: p.flowActivo,
    speedRatio: p.speedRatio,
    shake,
    gameTime: p.time,
  };
}

function frame(now) {
  requestAnimationFrame(frame);

  const seg = player.segmentAt(player.position);
  // Se descarta cualquier salto mayor a 0,25 s (pestaña en segundo plano):
  // arrastrar ese tiempo haría atravesar media pista en un frame.
  let elapsed = Math.max(0, Math.min(0.25, (now - lastTime) / 1000));
  if (state === 'playing') view.vigilar(elapsed);

  // Escala de tiempo de la cámara lenta: baja y vuelve a 1 con forma de
  // campana, así no se nota el corte.
  let escala = 1;
  let steps = 0;
  if (state === 'playing') {
    lentaPausa = Math.max(0, lentaPausa - elapsed);
    if (lenta > 0) {
      lenta = Math.max(0, lenta - elapsed);
      escala = 1 - (1 - LENTA_MINIMA) * Math.sin(Math.PI * (1 - lenta / LENTA_DURA));
    }
  }

  if (state === 'playing') {
    lastTime = now;
    accumulator += elapsed * escala;

    const input = readInput();
    while (accumulator >= FIXED_DT && steps < MAX_STEPS) {
      relaciones(FIXED_DT);
      player.update(FIXED_DT, input);
      grabadora.tomar(player);
      // Los rivales corren en el mismo subpaso y con la misma física.
      for (const b of bots) { b.player.update(FIXED_DT, b.input(FIXED_DT, track)); b.player.drainEvents(); }
      accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === MAX_STEPS) accumulator = 0;   // no acumular deuda

    handleEvents();
    updateHud();

    sfx.updateLoops(player.speedRatio, !player.airborne && !player.bailing,
                    player.grinding, player.drifting);
  } else {
    lastTime = now;
    if (state === 'cuenta') avanzarCuenta(elapsed);
    // Los menús siguen animando la escena de fondo; en pausa se congela.
    if (state === 'paused') elapsed = 0;
    sfx.updateLoops(0, false, false, false);
  }

  // Un temblor leve y permanente en velocidad punta, además de los golpes.
  const shake = Math.max(player.shake, player.speedRatio > 0.9 ? 0.12 : 0);

  const estados = corredores.map((c, i) => estadoDe(c.player, i === 0 ? shake : 0));
  // El fantasma corre en el tiempo de carrera del jugador; en el menú no sale.
  if (fantasma && state !== 'menu') estados.push(fantasma.estadoEn(player.time));
  const toma = state === 'menu' ? { menu: true }
    : state === 'cuenta' ? { salida: 1 - cuenta / cuentaTotal } : {};
  view.render(estados, elapsed * escala, toma);

  const fiesta = player.flowActivo ? 1 : player.combo.active && player.combo.multiplier >= 2 ? 0.6 : 0;
  musica.update(state === 'playing' || state === 'cuenta', player.speedRatio, fiesta);

  // Las pulsaciones nuevas se consumen una sola vez, al final del frame, sin
  // importar el estado: si no, se acumularían en los menús y al reanudar se
  // dispararía un truco fantasma. La excepción es un cuadro de juego sin
  // ningún paso de física (pasa en cámara lenta, o a 144 Hz): ahí nadie leyó
  // la tecla todavía y borrarla haría perder el truco.
  if (state !== 'playing' || steps > 0) justPressed.clear();
}

/* ------------------------------------------------------------------ */

buildProfile();
buildMinimap();
requestAnimationFrame(frame);
