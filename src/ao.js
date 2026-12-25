// (3.3.76) Oclusión ambiental (sombra de contacto): oscurece suavemente los rincones, el pie de las paredes, los aleros,
// los bajos de los coches y donde un objeto toca a otro, para que no parezcan pegados encima del suelo.
// Se calcula en pantalla con GTAO de three.js a media resolución a partir de la profundidad del propio dibujo (no hay que
// pintar la escena otra vez) y se mezcla en la pasada final, que además hace el tono (ACES) y el sRGB como antes.
// Solo en ordenador con calidad alta; en móvil, iPhone o modo ligero el juego se dibuja igual que siempre.
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { Bloom } from './bloom.js';

export class AmbientOcclusion {
  constructor(renderer, scene, camera, { samples = 4 } = {}) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.on = false; this.w = 0; this.h = 0; this.samples = samples;
    this.bloomOn = false; this.bloom = new Bloom(renderer); this.bloomK = 0.6; // (3.3.86) brillo de las luces, también sin oclusión
    this.intensity = 1; // 0 = sin oclusión (de noche baja, que la luz ya es casi toda directa de farolas)
    this.near = 70; this.far = 260; // a partir de aquí se va apagando (lejos la niebla y el tamaño ya no la dejan ver)
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, cameraNear: { value: 0.3 }, cameraFar: { value: 4000 }, intensity: { value: 1 }, fadeNear: { value: 70 }, fadeFar: { value: 260 }, showAO: { value: 0 }, tBloom: { value: null }, bloomK: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        #include <packing>
        uniform sampler2D tColor, tAO, tDepth, tBloom; uniform float cameraNear, cameraFar, intensity, fadeNear, fadeFar, showAO, bloomK; varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tColor, vUv);
          float d = texture2D(tDepth, vUv).x, ao = 1.0;
          if (d < 1.0 && intensity > 0.0) {
            float z = -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
            float k = intensity * (1.0 - smoothstep(fadeNear, fadeFar, z));
            ao = mix(1.0, clamp(texture2D(tAO, vUv).r, 0.0, 1.0), k);
          }
          gl_FragColor = vec4(mix(c.rgb, vec3(0.5), showAO) * ao, c.a); // showAO = 1: solo la oclusión, para ajustarla
          if (bloomK > 0.0) gl_FragColor.rgb += texture2D(tBloom, vUv).rgb * bloomK; // (3.3.86) halo de las luces
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false, toneMapped: true,
    }));
  }

  _make(w, h) {
    this.dispose();
    this.w = w; this.h = h;
    const depthTexture = new THREE.DepthTexture(w, h); depthTexture.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture });
    // (en three r160, pasarle la profundidad en el constructor falla: se crea sin ella y luego se le da la nuestra,
    // y se libera la pasada de normales que crea por su cuenta, que no se usa)
    this.madeAO = this.on; const u0 = this.quad.material.uniforms; u0.tColor.value = this.rt.texture; u0.tDepth.value = depthTexture;
    if (!this.on) return; // solo el brillo de las luces: sin la pasada de oclusión
    this.gtao = new GTAOPass(this.scene, this.camera, Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.gtao.setGBuffer(depthTexture); this.gtao.normalRenderTarget.depthTexture?.dispose(); this.gtao.normalRenderTarget.dispose();
    // radio en metros (probado en la plaza de Valde): marca el pie de las fachadas, los aleros, las tapias y los bajos
    // de los coches sin manchar fachadas enteras; distanceExponent > 1 concentra la sombra junto al rincón
    this.gtao.updateGtaoMaterial({ radius: 4, distanceExponent: 1.6, thickness: 4, distanceFallOff: 1, scale: 2.1, samples: 12, screenSpaceRadius: false });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
    const u = this.quad.material.uniforms; u.tColor.value = this.rt.texture; u.tDepth.value = depthTexture; u.tAO.value = this.gtao.pdRenderTarget.texture;
  }

  // pinta la escena; devuelve false si no está activa (y entonces el juego pinta como siempre)
  render() {
    if (!this.on && !this.bloomOn) return false;
    const r = this.renderer, s = r.getDrawingBufferSize(this._v ||= new THREE.Vector2()), w = s.x | 0, h = s.y | 0;
    if (w !== this.w || h !== this.h || !this.rt || this.madeAO !== this.on) this._make(w, h);
    const cam = this.camera, g = this.gtao;
    r.setRenderTarget(this.rt); r.render(this.scene, cam);
    const u = this.quad.material.uniforms;
    u.bloomK.value = this.bloomOn ? this.bloomK : 0; if (this.bloomOn) u.tBloom.value = this.bloom.render(this.rt.texture, w, h);
    if (!this.on) { u.intensity.value = 0; r.setRenderTarget(null); this.quad.render(r); return true; }
    const m = g.gtaoMaterial.uniforms;
    m.cameraNear.value = cam.near; m.cameraFar.value = cam.far;
    m.cameraProjectionMatrix.value.copy(cam.projectionMatrix); m.cameraProjectionMatrixInverse.value.copy(cam.projectionMatrixInverse);
    m.cameraWorldMatrix.value.copy(cam.matrixWorld);
    g.renderPass(r, g.gtaoMaterial, g.gtaoRenderTarget, 0xffffff, 1.0);
    g.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(cam.projectionMatrixInverse);
    g.renderPass(r, g.pdMaterial, g.pdRenderTarget, 0xffffff, 1.0);
    u.cameraNear.value = cam.near; u.cameraFar.value = cam.far; u.intensity.value = this.intensity; u.fadeNear.value = this.near; u.fadeFar.value = this.far;
    r.setRenderTarget(null); this.quad.render(r);
    return true;
  }

  dispose() {
    const g = this.gtao; this.gtao = null; // (GTAOPass.dispose() falla sin su normalRenderTarget, que aquí no existe)
    if (g) for (const o of [g.gtaoNoiseTexture, g.pdNoiseTexture, g.gtaoRenderTarget, g.pdRenderTarget, g.normalMaterial, g.gtaoMaterial, g.pdMaterial, g.copyMaterial, g.blendMaterial, g.depthRenderMaterial, g.fsQuad]) o?.dispose?.();
    this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.rt = null; this.w = this.h = 0;
  }
}
