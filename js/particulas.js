/*
 * particulas.js — Chispas del grind y polvo de los aterrizajes.
 *
 * Pensado para no costar nada en el celular: dos nubes de puntos con un tope
 * fijo de partículas (anillo: la más vieja se recicla), una draw call cada una
 * y cero reservas de memoria por cuadro. Cuando no queda ninguna viva, la nube
 * se oculta y ni siquiera se recorre.
 */

import * as THREE from '../vendor/three.module.js';

// Un punto redondo y difuso; sin textura los puntos de WebGL son cuadrados.
function texturaPunto() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

class Nube {
  /*
   * `tam` es el diámetro en metros (los puntos se achican con la distancia).
   * `gravedad` en m/s² hacia abajo (negativa = sube, como el polvo), y
   * `arrastre` frena la partícula en el aire.
   */
  constructor(escena, mapa, n, { tam, aditivo, gravedad, arrastre, alfa, enfria = false }) {
    this.n = n;
    this.enfria = enfria;
    this.gravedad = gravedad;
    this.arrastre = arrastre;
    this.alfa = alfa;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.vel = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);   // color de nacimiento
    this.vida = new Float32Array(n);
    this.vidaMax = new Float32Array(n);
    this.siguiente = 0;
    this.vivas = 0;

    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('color', this.aCol);

    this.puntos = new THREE.Points(geo, new THREE.PointsMaterial({
      size: tam, map: mapa, vertexColors: true, transparent: true,
      depthWrite: false, sizeAttenuation: true,
      blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    // Las posiciones cambian cada cuadro: la esfera envolvente quedaría vieja
    // y three.js descartaría la nube entera al salir de cuadro su origen.
    this.puntos.frustumCulled = false;
    this.puntos.renderOrder = 6;
    this.puntos.visible = false;
    this.puntos.userData.sombra = 'no';
    escena.add(this.puntos);
  }

  emitir(x, y, z, vx, vy, vz, vida, r, g, b) {
    const i = this.siguiente;
    this.siguiente = (i + 1) % this.n;
    if (this.vida[i] <= 0) this.vivas++;
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.base[k] = r; this.base[k + 1] = g; this.base[k + 2] = b;
    this.vida[i] = this.vidaMax[i] = vida;
    this.puntos.visible = true;
  }

  update(dt) {
    if (this.vivas === 0) return;
    const roce = Math.max(0, 1 - this.arrastre * dt);
    let vivas = 0;
    for (let i = 0; i < this.n; i++) {
      const c = i * 4;
      if (this.vida[i] <= 0) { this.col[c + 3] = 0; continue; }
      this.vida[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] -= this.gravedad * dt;
      this.vel[k] *= roce; this.vel[k + 1] *= roce; this.vel[k + 2] *= roce;
      this.pos[k]     += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = Math.max(0, this.vida[i] / this.vidaMax[i]);   // 1 al nacer, 0 al morir
      // La chispa se enfría al envejecer: el azul y el verde bajan antes que el
      // rojo, y pasa de amarillo a naranjo. El polvo sólo se desvanece.
      const e = this.enfria ? t : 1;
      this.col[c]     = this.base[k];
      this.col[c + 1] = this.base[k + 1] * (0.55 + 0.45 * e);
      this.col[c + 2] = this.base[k + 2] * e;
      this.col[c + 3] = this.alfa * t;
      if (this.vida[i] > 0) vivas++;
    }
    this.vivas = vivas;
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    if (vivas === 0) this.puntos.visible = false;
  }
}

export class Particulas {
  constructor(escena) {
    const mapa = texturaPunto();
    this.chispas = new Nube(escena, mapa, 128,
      { tam: 0.28, aditivo: true, gravedad: 9.8, arrastre: 1.2, alfa: 1, enfria: true });
    this.polvo = new Nube(escena, mapa, 48,
      { tam: 0.9, aditivo: false, gravedad: -0.4, arrastre: 2.6, alfa: 0.5 });
    this.resto = 0;   // fracción de chispa pendiente entre cuadros
  }

  /*
   * Chispas mientras se grindea, a ritmo constante (no por cuadro: a 144 Hz
   * saldrían el doble que a 60). `s` es la muestra de pista con los vectores
   * adelante (fx, fz) y derecha (rx, rz); salen hacia atrás y hacia arriba.
   */
  chispasEn(p, s, rapidez, dt) {
    this.resto += dt * (70 + 110 * rapidez);
    while (this.resto >= 1) {
      this.resto -= 1;
      const atras = 1.5 + Math.random() * 3.5;
      const lado = (Math.random() - 0.5) * 2.4;
      this.chispas.emitir(
        p.x + (Math.random() - 0.5) * 0.3, p.y + 0.05, p.z + (Math.random() - 0.5) * 0.3,
        -s.fx * atras + s.rx * lado, 1.2 + Math.random() * 2.6, -s.fz * atras + s.rz * lado,
        0.22 + Math.random() * 0.3,
        1, 0.82 + Math.random() * 0.15, 0.35 + Math.random() * 0.25);
    }
  }

  // Una nube de polvo en el suelo. `fuerza` 0..1 escala cantidad y alcance.
  polvoEn(p, fuerza = 0.5) {
    const n = 6 + Math.round(fuerza * 12);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.8 + Math.random() * 1.8 * (0.5 + fuerza);
      const tono = 0.85 + Math.random() * 0.15;
      this.polvo.emitir(
        p.x + Math.cos(a) * 0.3, p.y + 0.08, p.z + Math.sin(a) * 0.3,
        Math.cos(a) * v, 0.4 + Math.random() * 0.9, Math.sin(a) * v,
        0.45 + Math.random() * 0.4,
        0.80 * tono, 0.72 * tono, 0.58 * tono);
    }
  }

  update(dt) {
    this.chispas.update(dt);
    this.polvo.update(dt);
  }
}

/*
 * Estela luminosa de la tabla. Es una cinta de N tramos que se reescribe en el
 * mismo búfer; con mezcla aditiva, apagarla es llevar el color a negro.
 */
const TRAMOS = 34;
export class Estela {
  constructor(escena) {
    this.puntos = [];
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(TRAMOS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(TRAMOS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let i = 0; i < TRAMOS - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    g.setIndex(idx);
    this.malla = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    this.malla.frustumCulled = false;
    this.malla.renderOrder = 5;
    this.malla.visible = false;
    escena.add(this.malla);
    this.reloj = 0;
  }

  limpiar() { this.puntos.length = 0; this.malla.visible = false; }

  // `flow` 0..1 cambia el color de brasa a neón; `fuerza` manda la opacidad.
  update(p, s, dt, flow, fuerza) {
    this.reloj += dt;
    // A ritmo fijo, para que el largo no dependa de los cuadros por segundo.
    if (this.reloj >= 1 / 60 || !this.puntos.length) {
      this.reloj = 0;
      const n = this.puntos.length >= TRAMOS ? this.puntos.pop() : {};
      n.x = p.x; n.y = p.y + 0.05; n.z = p.z; n.rx = s.rx; n.rz = s.rz; n.f = Math.min(1.4, fuerza); n.k = flow;
      this.puntos.unshift(n);
    }
    let viva = false;
    for (let i = 0; i < TRAMOS; i++) {
      const q = this.puntos[Math.min(i, this.puntos.length - 1)];
      const t = 1 - i / (TRAMOS - 1);
      const w = 0.02 + 0.07 * t;
      const a = q.f * t * t * 0.5;
      if (a > 0.01) viva = true;
      this.pos.setXYZ(i * 2, q.x - q.rx * w, q.y, q.z - q.rz * w);
      this.pos.setXYZ(i * 2 + 1, q.x + q.rx * w, q.y, q.z + q.rz * w);
      const r = (1.6 * (1 - q.k) + 0.15 * q.k) * a, v = (0.55 * (1 - q.k) + 1.9 * q.k) * a, b = (0.12 * (1 - q.k) + 1.7 * q.k) * a;
      this.col.setXYZ(i * 2, r, v, b);
      this.col.setXYZ(i * 2 + 1, r, v, b);
    }
    this.pos.needsUpdate = this.col.needsUpdate = true;
    this.malla.visible = viva;
  }
}
