/*
 * optimizar.js — Fusión de mallas estáticas.
 *
 * Cada árbol eran entre 4 y 8 mallas sueltas y cada casa con nombre propio unas
 * veinte: ~700 llamadas de dibujo por cuadro, y el doble con sombras. Aquí se
 * juntan todas las que no llevan textura en unas pocas mallas grandes, con el
 * color de cada material pasado a color de vértice.
 *
 * Se agrupa por cuadrícula de CELDA metros y no en una sola malla, para que
 * three.js siga descartando lo que queda fuera de cuadro.
 */

import * as THREE from '../vendor/three.module.js';

const CELDA = 180;

const fusionable = o =>
  o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh &&
  !Array.isArray(o.material) && o.material.isMeshLambertMaterial &&
  !o.material.map && !o.material.transparent && !o.material.vertexColors &&
  o.material.emissive.getHex() === 0 && !o.userData.sombra;

export function fusionarEstaticos(escena) {
  escena.updateMatrixWorld(true);
  const grupos = new Map();
  const quitar = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();

  escena.traverse(o => {
    if (!fusionable(o)) return;
    const g = o.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    // Terreno, solera y otras mallas largas ya son una sola llamada.
    if (g.boundingSphere.radius > 40) return;

    p.setFromMatrixPosition(o.matrixWorld);
    const clave = `${Math.floor(p.x / CELDA)},${Math.floor(p.z / CELDA)},${o.material.side}`;
    let e = grupos.get(clave);
    if (!e) grupos.set(clave, e = { side: o.material.side, pos: [], nor: [], col: [], idx: [] });

    const base = e.pos.length / 3;
    const ap = g.attributes.position, an = g.attributes.normal, c = o.material.color;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < ap.count; i++) {
      p.fromBufferAttribute(ap, i).applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(an, i).applyMatrix3(nm).normalize();
      e.pos.push(p.x, p.y, p.z);
      e.nor.push(n.x, n.y, n.z);
      e.col.push(c.r, c.g, c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) e.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < ap.count; i++) e.idx.push(base + i);
    quitar.push(o);
  });

  for (const o of quitar) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); }

  for (const e of grupos.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(e.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(e.col, 3));
    g.setIndex(e.idx);
    // Centrada en su propio lugar y no en el origen: three.js ordena de cerca a
    // lejos por la posición de la malla, y eso ahorra pintar lo que queda tapado.
    g.computeBoundingSphere();
    const c = g.boundingSphere.center.clone();
    g.translate(-c.x, -c.y, -c.z);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: e.side }));
    m.position.copy(c);
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    escena.add(m);
  }
  return { antes: quitar.length, despues: grupos.size };
}
