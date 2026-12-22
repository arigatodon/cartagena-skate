/*
 * musica.js — Cumbia sintetizada que sigue la bajada.
 *
 * Igual que los efectos, se genera entera con WebAudio. Son capas que entran
 * según lo que pasa: güiro y bajo siempre; el órgano a contratiempo con la
 * velocidad; la melodía y el platillo cuando estás en Flow o en un combo.
 *
 * Las notas se agendan con el reloj de audio, un poco adelantadas: agendarlas
 * con el reloj de los cuadros haría que el ritmo tropezara con cada tirón.
 */

const BPM = 102;
const PASO = 60 / BPM / 4;              // semicorchea
const ADELANTO = 0.16;                  // s que se agendan por delante

// Am – F – C – G, un acorde por compás. Semitonos desde La.
const ACORDES = [
  { bajo: 0,  notas: [0, 3, 7] },
  { bajo: -4, notas: [-4, 0, 3] },
  { bajo: 3,  notas: [-2, 3, 7] },
  { bajo: -2, notas: [-2, 2, 5] },
];
// Melodía de cuatro compases (null = silencio), en semitonos desde La.
const MELODIA = [
  12, null, null, 12, 15, null, 14, null, 12, null, 10, null, 7, null, null, null,
  8, null, null, 8, 12, null, 10, null, 8, null, 7, null, 3, null, null, null,
  7, null, null, 7, 10, null, 12, null, 15, null, 14, null, 12, null, 10, null,
  14, null, null, 14, 12, null, 10, null, 11, null, null, 10, 7, null, null, null,
];
const LA = 220;
const hz = (semi, base = LA) => base * Math.pow(2, semi / 12);

export class Musica {
  constructor(sfx) {
    this.sfx = sfx;
    this.activa = true;
    this.paso = 0;
    this.proximo = 0;
    this.vel = 0;
    this.fiesta = 0;
  }

  init() {
    const ctx = this.sfx.ctx;
    if (!ctx || this.salida) return;
    this.salida = ctx.createGain();
    this.salida.gain.value = 0;
    this.filtro = ctx.createBiquadFilter();
    this.filtro.type = 'lowpass';
    this.filtro.frequency.value = 900;
    this.salida.connect(this.filtro).connect(this.sfx.master);
  }

  alternar() { this.activa = !this.activa; return this.activa; }

  /*
   * Una vez por cuadro. `suena` es si hay partida en curso: en pausa se apaga
   * con un filtro que se cierra, no de golpe.
   */
  update(suena, velocidad, fiesta) {
    const ctx = this.sfx.ctx;
    if (!ctx || !this.salida) return;
    const t = ctx.currentTime;
    const on = suena && this.activa;
    this.vel = velocidad;
    this.fiesta += (fiesta - this.fiesta) * 0.08;
    this.salida.gain.setTargetAtTime(on ? 0.5 : 0, t, on ? 0.1 : 0.25);
    this.filtro.frequency.setTargetAtTime(on ? 1300 + velocidad * 5200 + this.fiesta * 6000 : 300, t, 0.2);
    if (!on) { this.proximo = 0; return; }
    if (this.proximo < t) this.proximo = t + 0.04;   // arranque, o vuelta de otra pestaña
    while (this.proximo < t + ADELANTO) {
      this.tocar(this.paso, this.proximo);
      this.paso = (this.paso + 1) % 64;
      this.proximo += PASO;
    }
  }

  tocar(i, t) {
    const n = i % 16, ac = ACORDES[(i >> 4) % 4];
    // Güiro: largo-corto-corto, la firma de la cumbia.
    if (n % 4 === 0) this.ruido(t, 0.11, 0.075, 5200);
    else if (n % 4 !== 1) this.ruido(t, 0.035, 0.05, 6800);
    // Bombo y tumba.
    if (n === 0 || n === 8) this.golpe(t, 120, 42, 0.22, 0.5);
    if (n === 6 || n === 14) this.golpe(t, 260, 170, 0.12, 0.16);
    // Bajo: tónica, y quinta-octava para empujar al compás siguiente.
    if (n === 0) this.nota(t, hz(ac.bajo, 55), 0.3, 0.34, 'triangle');
    if (n === 4 || n === 12) this.nota(t, hz(ac.bajo + 7, 55), 0.16, 0.26, 'triangle');
    if (n === 8) this.nota(t, hz(ac.bajo + 12, 55), 0.2, 0.26, 'triangle');
    // Órgano a contratiempo.
    if (this.vel > 0.28 && n % 4 === 2) {
      for (const s of ac.notas) this.nota(t, hz(s), 0.09, 0.055, 'square');
    }
    if (this.fiesta > 0.3) {
      if (n % 4 === 2) this.ruido(t, 0.09, 0.06 * this.fiesta, 9000);
      const m = MELODIA[i];
      if (m !== null) {
        this.nota(t, hz(m), 0.17, 0.09 * this.fiesta, 'sawtooth');
        this.nota(t, hz(m) * 1.006, 0.17, 0.06 * this.fiesta, 'square');
      }
    }
  }

  env(t, dur, pico) {
    const g = this.sfx.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pico, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.salida);
    return g;
  }

  nota(t, f, dur, gan, tipo) {
    const o = this.sfx.ctx.createOscillator();
    o.type = tipo; o.frequency.value = f;
    o.connect(this.env(t, dur, gan));
    o.start(t); o.stop(t + dur + 0.02);
  }

  golpe(t, de, a, dur, gan) {
    const o = this.sfx.ctx.createOscillator();
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(a, t + dur * 0.7);
    o.connect(this.env(t, dur, gan));
    o.start(t); o.stop(t + dur + 0.02);
  }

  ruido(t, dur, gan, corte) {
    const s = this.sfx.ctx.createBufferSource();
    s.buffer = this.sfx.noiseBuffer;
    const f = this.sfx.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = corte;
    s.connect(f).connect(this.env(t, dur, gan * 3));
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
  }
}
