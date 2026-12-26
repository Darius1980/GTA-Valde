// (3.3.86) Brillo de las luces (emissive bloom): lo que brilla más que la luz normal de la escena (farolas, faros, pilotos,
// ventanas encendidas, el sol en el agua o en un cromado) deja un halo suave alrededor, como en una cámara de verdad.
// Se hace sobre el dibujo de la escena en HDR (antes del tono ACES): se quedan solo los píxeles por encima del umbral,
// se reducen en 5 escalones (1/2 … 1/32) y se vuelven a ampliar sumándolos; el resultado se suma en la pasada final.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Bloom {
  constructor(renderer, levels = 5) {
    this.renderer = renderer; this.levels = levels; this.rts = []; this.ups = []; this.w = 0; this.h = 0;
    this.threshold = 1.6; this.knee = 0.4;
    const mk = (fs, u) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false }));
    // umbral suave (rodilla) y tope, para que un píxel suelto muy brillante no parpadee como un flash
    this.bright = mk(`uniform sampler2D tIn; uniform vec2 px; uniform float th, knee; varying vec2 vUv;
      void main() {
        vec3 c = (texture2D(tIn, vUv + px * vec2(-0.5, -0.5)).rgb + texture2D(tIn, vUv + px * vec2(0.5, -0.5)).rgb + texture2D(tIn, vUv + px * vec2(-0.5, 0.5)).rgb + texture2D(tIn, vUv + px * vec2(0.5, 0.5)).rgb) * 0.25;
        c = min(c, vec3(6.0)); // (3.3.93) tope más bajo: un faro de cara ya no tapa media pantalla
        float l = max(c.r, max(c.g, c.b)), s = clamp(l - th + knee, 0.0, 2.0 * knee); s = s * s / (4.0 * knee + 1e-4);
        gl_FragColor = vec4(c * max(s, l - th) / max(l, 1e-4), 1.0);
      }`, { tIn: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 1 }, knee: { value: 0.5 } });
    this.down = mk(`uniform sampler2D tIn; uniform vec2 px; varying vec2 vUv;
      void main() { // 4 muestras bilineales en diagonal + el centro: reduce a la mitad sin escalones
        vec3 c = texture2D(tIn, vUv).rgb * 0.5 + (texture2D(tIn, vUv + px * vec2(-1, -1)).rgb + texture2D(tIn, vUv + px * vec2(1, -1)).rgb + texture2D(tIn, vUv + px * vec2(-1, 1)).rgb + texture2D(tIn, vUv + px * vec2(1, 1)).rgb) * 0.125;
        gl_FragColor = vec4(c, 1.0);
      }`, { tIn: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = mk(`uniform sampler2D tLow, tHigh; uniform vec2 px; varying vec2 vUv;
      void main() { // tienda 3×3 del escalón pequeño + el escalón actual
        vec3 c = texture2D(tLow, vUv).rgb * 4.0;
        c += (texture2D(tLow, vUv + px * vec2(-1, 0)).rgb + texture2D(tLow, vUv + px * vec2(1, 0)).rgb + texture2D(tLow, vUv + px * vec2(0, -1)).rgb + texture2D(tLow, vUv + px * vec2(0, 1)).rgb) * 2.0;
        c += texture2D(tLow, vUv + px * vec2(-1, -1)).rgb + texture2D(tLow, vUv + px * vec2(1, -1)).rgb + texture2D(tLow, vUv + px * vec2(-1, 1)).rgb + texture2D(tLow, vUv + px * vec2(1, 1)).rgb;
        gl_FragColor = vec4(c / 16.0 + texture2D(tHigh, vUv).rgb, 1.0);
      }`, { tLow: { value: null }, tHigh: { value: null }, px: { value: new THREE.Vector2() } });
  }
  _make(w, h) {
    this.dispose(); this.w = w; this.h = h;
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    for (let i = 0; i < this.levels; i++) { const W = Math.max(1, w >> (i + 1)), H = Math.max(1, h >> (i + 1)); this.rts.push(new THREE.WebGLRenderTarget(W, H, o)); if (i < this.levels - 1) this.ups.push(new THREE.WebGLRenderTarget(W, H, o)); }
  }
  // entrada: la textura HDR de la escena; salida: la textura del halo (a media resolución)
  render(tex, w, h) {
    if (w !== this.w || h !== this.h || !this.rts.length) this._make(w, h);
    const r = this.renderer, R = this.rts, U = this.ups;
    let u = this.bright.material.uniforms; u.tIn.value = tex; u.px.value.set(1 / w, 1 / h); u.th.value = this.threshold; u.knee.value = this.knee;
    r.setRenderTarget(R[0]); this.bright.render(r);
    u = this.down.material.uniforms;
    for (let i = 1; i < R.length; i++) { u.tIn.value = R[i - 1].texture; u.px.value.set(1 / R[i - 1].width, 1 / R[i - 1].height); r.setRenderTarget(R[i]); this.down.render(r); }
    u = this.up.material.uniforms; let low = R[R.length - 1];
    for (let i = R.length - 2; i >= 0; i--) { u.tLow.value = low.texture; u.tHigh.value = R[i].texture; u.px.value.set(1 / low.width, 1 / low.height); r.setRenderTarget(U[i]); this.up.render(r); low = U[i]; }
    return low.texture;
  }
  dispose() { for (const t of [...this.rts, ...this.ups]) t.dispose(); this.rts = []; this.ups = []; this.w = this.h = 0; }
}
