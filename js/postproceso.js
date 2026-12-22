/*
 * postproceso.js — Resplandor, desenfoque de velocidad y color final.
 *
 * Una sola cadena corta, sin dependencias:
 *
 *   escena (HDR) -> brillos a 1/5 -> desenfoque H y V -> composición
 *
 * La composición hace en UNA pasada todo lo demás (suavizado de bordes, resplandor, desenfoque
 * radial, líneas de velocidad, viñeta, grano, tinte del Flow): cada pasada a
 * pantalla completa cuesta ancho de banda, que es justo lo que le falta a una
 * GPU integrada.
 */

import * as THREE from '../vendor/three.module.js';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class PostProceso {
  constructor(renderer) {
    this.r = renderer;
    this.brillo = true;

    const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rtEscena = new THREE.WebGLRenderTarget(4, 4,
      // Sin MSAA: en HDR costaba 3 ms por cuadro a 1080p en una GPU integrada.
      // El suavizado de bordes lo hace la composición.
      { type: THREE.HalfFloatType });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, hdr);

    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.escena = new THREE.Scene();
    this.escena.add(this.quad);

    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
      uniforms, fragmentShader, vertexShader: VERT, depthTest: false, depthWrite: false });

    // Sólo pasa lo que supera el blanco: sol, reflejos, ventanas y neones.
    this.mBrillo = mat({ t: { value: null }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(t, vUv + px*vec2(-1.,-1.)).rgb + texture2D(t, vUv + px*vec2(1.,-1.)).rgb
               + texture2D(t, vUv + px*vec2(-1.,1.)).rgb + texture2D(t, vUv + px*vec2(1.,1.)).rgb;
        c = min(c * 0.25, vec3(12.0));
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(0.85, 2.2, l), 1.0);
      }`);

    this.mBlur = mat({ t: { value: null }, dir: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(t, vUv).rgb * 0.227;
        c += (texture2D(t, vUv + dir*1.385).rgb + texture2D(t, vUv - dir*1.385).rgb) * 0.316;
        c += (texture2D(t, vUv + dir*3.231).rgb + texture2D(t, vUv - dir*3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`);

    this.mFinal = mat({
      t: { value: null }, b: { value: null }, kb: { value: 0.55 },
      vel: { value: 0 }, flow: { value: 0 }, golpe: { value: 0 },
      px: { value: new THREE.Vector2() }, aspecto: { value: 1 }, tiempo: { value: 0 },
    }, `
      uniform sampler2D t, b;
      uniform vec2 px;
      uniform float kb, vel, flow, golpe, aspecto, tiempo;
      varying vec2 vUv;
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float lum(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
      // FXAA corto: busca el sentido del borde y promedia a lo largo de él.
      vec3 suave(vec2 u){
        vec3 m = texture2D(t, u).rgb;
        float a = lum(texture2D(t, u + px*vec2(-1.0,-1.0)).rgb), b2 = lum(texture2D(t, u + px*vec2(1.0,-1.0)).rgb);
        float d = lum(texture2D(t, u + px*vec2(-1.0, 1.0)).rgb), e = lum(texture2D(t, u + px*vec2(1.0, 1.0)).rgb);
        float lm = lum(m), mn = min(lm, min(min(a,b2), min(d,e))), mx = max(lm, max(max(a,b2), max(d,e)));
        if (mx - mn < max(0.02, mx*0.10)) return m;
        vec2 dir = vec2(-((a+b2)-(d+e)), (a+d)-(b2+e));
        float k = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a+b2+d+e)*0.03125, 0.0078));
        dir = clamp(dir*k, vec2(-6.0), vec2(6.0)) * px;
        vec3 A = 0.5*(texture2D(t, u - dir*0.1667).rgb + texture2D(t, u + dir*0.1667).rgb);
        vec3 B = A*0.5 + 0.25*(texture2D(t, u - dir*0.5).rgb + texture2D(t, u + dir*0.5).rgb);
        float lb = lum(B);
        return (lb < mn || lb > mx) ? A : B;
      }
      void main(){
        vec2 c = vUv - vec2(0.5, 0.52);
        float r = length(c * vec2(aspecto, 1.0)) / length(vec2(aspecto, 1.0) * 0.5);
        float borde = smoothstep(0.35, 1.0, r);

        // Desenfoque radial: nada en el centro, donde se lee la pista.
        float k = (vel*0.030 + flow*0.028) * borde;
        vec3 col;
        if (k <= 0.002) col = suave(vUv);
        else {
          col = texture2D(t, vUv).rgb + texture2D(t, vUv - c*k*0.5).rgb + texture2D(t, vUv - c*k).rgb + texture2D(t, vUv - c*k*1.5).rgb;
          col *= 0.25;
          // Separación de color en los bordes, sólo en Flow.
          col.r = mix(col.r, texture2D(t, vUv - c*k*0.8 + c*0.006).r, flow*borde*0.7);
        }
        col += texture2D(b, vUv).rgb * kb;

        // Líneas de velocidad: rayos finos que nacen en el borde.
        if (r > 0.6 && vel + flow > 0.01) {
        float a = atan(c.y, c.x * aspecto);
        float s = floor(a * 46.0);
        float raya = step(0.86, hash(vec2(s, floor(tiempo*16.0))));
        float fino = 1.0 - abs(fract(a*46.0)*2.0 - 1.0);
        vec3 tinte = mix(vec3(1.0, 0.86, 0.66), vec3(0.35, 1.0, 0.92), flow);
        col += tinte * raya * fino * smoothstep(0.62, 1.15, r) * (vel*0.22 + flow*0.45);
        }

        // Neón del Flow en los bordes: turquesa abajo, magenta arriba.
        col += mix(vec3(0.02, 0.75, 0.68), vec3(0.95, 0.12, 0.55), vUv.y) * pow(borde, 2.2) * flow * 0.55;
        col += vec3(1.0, 0.85, 0.6) * golpe * 0.35;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>

        vec3 g = gl_FragColor.rgb;
        // Sombras hacia el petróleo, luces hacia el durazno.
        float l = dot(g, vec3(0.299, 0.587, 0.114));
        g += mix(vec3(-0.012, 0.010, 0.028), vec3(0.030, 0.006, -0.022), smoothstep(0.1, 0.8, l));
        g = mix(vec3(l), g, 1.16);
        g *= 1.0 - 0.30 * smoothstep(0.55, 1.15, r);
        g += (hash(vUv*913.0 + fract(tiempo)) - 0.5) * 0.022;
        gl_FragColor.rgb = g;
      }`);
  }

  // Tamaño en píxeles reales del lienzo.
  tamano(w, h) {
    this.rtEscena.setSize(w, h);
    const qw = Math.max(2, Math.round(w / 5)), qh = Math.max(2, Math.round(h / 5));
    this.rtA.setSize(qw, qh);
    this.rtB.setSize(qw, qh);
    this.mBrillo.uniforms.px.value.set(1 / w, 1 / h);
    this.mFinal.uniforms.px.value.set(1 / w, 1 / h);
    this.mFinal.uniforms.aspecto.value = w / h;
  }

  pasada(material, destino) {
    this.quad.material = material;
    this.r.setRenderTarget(destino);
    this.r.render(this.escena, this.cam);
  }

  render(escena, camara, { vel = 0, flow = 0, golpe = 0, tiempo = 0 } = {}) {
    const r = this.r;
    r.setRenderTarget(this.rtEscena);
    r.render(escena, camara);

    if (this.brillo) {
      this.mBrillo.uniforms.t.value = this.rtEscena.texture;
      this.pasada(this.mBrillo, this.rtA);
      const u = this.mBlur.uniforms, w = this.rtA.width, h = this.rtA.height;
      for (const paso of [1, 2.6]) {
        u.t.value = this.rtA.texture; u.dir.value.set(paso / w, 0); this.pasada(this.mBlur, this.rtB);
        u.t.value = this.rtB.texture; u.dir.value.set(0, paso / h); this.pasada(this.mBlur, this.rtA);
      }
    }
    const f = this.mFinal.uniforms;
    f.t.value = this.rtEscena.texture;
    f.b.value = this.rtA.texture;
    f.kb.value = this.brillo ? 0.55 : 0;
    f.vel.value = vel; f.flow.value = flow; f.golpe.value = golpe;
    f.tiempo.value = tiempo % 60;
    this.pasada(this.mFinal, null);
  }
}
