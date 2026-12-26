// Tiempo: despejado, nubes, niebla, lluvia, tormenta y nieve, con cambios graduales.
// La lluvia moja el suelo (brilla y se oscurece) y la nieve lo cubre poco a poco.
// (1.55) Sigue la estación del año real (nieve solo en invierno, tormentas de verano por la tarde, nieblas de otoño
// e invierno), con temperatura y viento. Tormentas con rayos y truenos, heladas y hielo en la calzada, charcos que
// hacen flotar el coche a mucha velocidad, agua que salpican las ruedas, arco iris después de llover y bancos de
// niebla sobre los embalses al amanecer.
import * as THREE from 'three';

const KINDS = {
  clear:  { icon: '☀️', name: 'Despejado', cloud: 0,   fog: 0,    rain: 0,   snow: 0, storm: 0, wind: 3 },
  cloudy: { icon: '☁️', name: 'Nublado',   cloud: 0.7, fog: 0.1,  rain: 0,   snow: 0, storm: 0, wind: 6 },
  fog:    { icon: '🌫️', name: 'Niebla',    cloud: 0.6, fog: 1,    rain: 0,   snow: 0, storm: 0, wind: 0.5 },
  rain:   { icon: '🌧️', name: 'Lluvia',    cloud: 0.9, fog: 0.35, rain: 1,   snow: 0, storm: 0, wind: 7 },
  storm:  { icon: '⛈️', name: 'Tormenta',  cloud: 1,   fog: 0.4,  rain: 1,   snow: 0, storm: 1, wind: 15 },
  snow:   { icon: '❄️', name: 'Nieve',     cloud: 0.8, fog: 0.45, rain: 0,   snow: 1, storm: 0, wind: 5 },
};
const ORDER = ['clear', 'cloudy', 'fog', 'rain', 'storm', 'snow'];
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// estación: 1 a mediados de enero (frío), 0 a mediados de julio, según la fecha real
export function coldness(date = new Date()) {
  const doy = (date - new Date(date.getFullYear(), 0, 0)) / 864e5;
  return 0.5 + 0.5 * Math.cos((doy - 15) / 365.25 * Math.PI * 2);
}
// probabilidades de cada tiempo según la hora y la estación (las mismas en presencia.php para jugar en línea)
export function weights(hour, cold) {
  const warm = 1 - cold, morning = hour > 4 && hour < 11, afternoon = hour > 13 && hour < 21;
  return {
    // (3.3.18, Darío: «en Zamora nieva poquito, un par de veces al año; sí hay nieblas y lluvia») la nieve, solo en lo
    // más crudo del invierno y muy de tarde en tarde (antes salía en ~1 de cada 8 cambios); más nieblas y más lluvia
    clear: 32 + 18 * warm, cloudy: 22,
    fog: (morning ? 12 + 32 * cold : 4 + 9 * cold),
    rain: 14 + 16 * cold,
    storm: (afternoon ? 3 + 16 * warm * warm : 1 + 3 * warm * warm),
    snow: 0.8 * smooth(0.8, 0.98, cold),
  };
}
function choose(hour, cold) {
  const w = weights(hour, cold); let r = Math.random() * Object.values(w).reduce((a, b) => a + b);
  for (const k of ORDER) { r -= w[k]; if (r <= 0) return k; }
  return 'clear';
}

// suelo mojado, nevado o helado en cualquier material: se inyecta en el shader
export function weatherize(mat, U) {
  if (mat.userData.weather) return; mat.userData.weather = true; // dos veces declaraba uWet dos veces y el sombreador no compilaba (suelo invisible)
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uWet = U.wet; sh.uniforms.uSnowCover = U.snow; sh.uniforms.uFrost = U.frost;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet; uniform float uSnowCover; uniform float uFrost;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float upW = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);
        float flatK = smoothstep(0.55, 0.85, upW);
        diffuseColor.rgb *= 1.0 - 0.38 * uWet * flatK;
        roughnessFactor = mix(roughnessFactor, 0.18, uWet * flatK * 0.85);
        float fr = uFrost * flatK; // escarcha: una película blanquecina y algo brillante
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.87, 0.93), fr * 0.55);
        roughnessFactor = mix(roughnessFactor, 0.35, fr * 0.6);
        float sn = uSnowCover * smoothstep(0.35, 0.75, upW);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.96), sn);
        roughnessFactor = mix(roughnessFactor, 0.75, sn);
      }`);
  };
  mat.customProgramCacheKey = () => (mat.uuid + 'w2');
  mat.needsUpdate = true;
}

function softTex(size, blobs) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  for (let i = 0; i < blobs; i++) {
    const x = size * (0.25 + Math.random() * 0.5), y = size * (0.3 + Math.random() * 0.4), r = size * (0.12 + Math.random() * 0.22);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(c);
}

export class Weather {
  constructor({ scene, isMobile }) {
    this.scene = scene; this.isMobile = isMobile;
    this.U = { wet: { value: 0 }, snow: { value: 0 }, frost: { value: 0 } };
    this.cold = coldness();
    this.kind = 'clear'; this.cur = { ...KINDS.clear }; this.timer = 140 + Math.random() * 120;
    this.nextKind = choose(12, this.cold);
    this.grip = 1; this.ice = 0; this.aqua = 0; this.temp = 12; this.dayOff = 0; this.dayOffFor = -1;
    this.wind = { speed: 3, dir: Math.random() * Math.PI * 2, x: 0, z: 0, gust: 0 };
    this.rainbow = 0; this.wasRain = 0; this.mist = 0; this.flash = 0;
    this.toast = null; this.thunder = null; this.ground = null; this.outer = null; this.warned = {};
    // lluvia: segmentos que caen
    const N = isMobile ? 900 : 1800; this.N = N;
    const rp = new Float32Array(N * 6); this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) this.drops.set([(Math.random() - 0.5) * 70, Math.random() * 30, (Math.random() - 0.5) * 70], i * 3);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0, depthWrite: false }));
    this.rain.frustumCulled = false; scene.add(this.rain);
    // nieve: copos que bajan despacio y se mecen
    const sp = new Float32Array(N * 3); this.flakes = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) this.flakes.set([(Math.random() - 0.5) * 70, Math.random() * 30, (Math.random() - 0.5) * 70], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.dot = new THREE.CanvasTexture(c);
    // (1.70) bólidos y estrellas fugaces gordas: una cabeza que brilla y una estela de puntos de luz que se apagan
    { const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const g2 = c2.getContext('2d');
      const r2 = g2.createRadialGradient(32, 32, 0, 32, 32, 32); r2.addColorStop(0, 'rgba(255,255,255,1)'); r2.addColorStop(0.2, 'rgba(255,255,255,0.8)'); r2.addColorStop(0.5, 'rgba(255,255,255,0.18)'); r2.addColorStop(1, 'rgba(255,255,255,0)');
      g2.fillStyle = r2; g2.fillRect(0, 0, 64, 64); this.glowTex = new THREE.CanvasTexture(c2); }
    this.fb = null; this.fbT = 60 + Math.random() * 120;
    this.fbSprites = [];
    for (let i = 0; i < 150; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
      sp.visible = false; sp.frustumCulled = false; sp.renderOrder = 3; scene.add(sp); this.fbSprites.push(sp);
    }
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.22, map: this.dot, transparent: true, opacity: 0, depthWrite: false }));
    this.snow.frustumCulled = false; scene.add(this.snow);
    // agua que levantan las ruedas con el suelo mojado (3.3.94, Darío: «poco realista»): una neblina fina detrás de cada rueda trasera que se
    // ensancha y se queda flotando (como la estela de un coche en la autovía) y unas gotitas que salta el dibujo de la rueda.
    // Partículas de tamaño propio y transparencia propia en un solo Points (una llamada de dibujo), sin texturas
    const S = isMobile ? 200 : 420; this.sprayN = S; this.sprayI = 0;
    this.sprayP = new Float32Array(S * 3); this.sprayV = new Float32Array(S * 3); this.sprayL = new Float32Array(S); this.sprayM = new Float32Array(S).fill(1);
    this.sprayS0 = new Float32Array(S); this.sprayS1 = new Float32Array(S); this.sprayA = new Float32Array(S); this.sprayK = new Uint8Array(S);
    const spg = new THREE.BufferGeometry();
    spg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * 3).fill(-9999), 3));
    spg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(S), 1));
    spg.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(S), 1));
    const seed = new Float32Array(S); for (let i = 0; i < S; i++) seed[i] = Math.random() * 6.283; spg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.sprayU = { uCol: { value: new THREE.Color(0xc9d0d6) }, uH: { value: 800 } };
    this.spray = new THREE.Points(spg, new THREE.ShaderMaterial({
      uniforms: this.sprayU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute float aSize; attribute float aAlpha; attribute float aSeed; uniform float uH; varying float vA; varying float vS;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          float d = max(0.5, -mv.z); vA = aAlpha * (1.0 - smoothstep(45.0, 80.0, d)); vS = aSeed;
          gl_PointSize = min(aSize * projectionMatrix[1][1] * uH * 0.5 / d, uH * 0.4); if (aAlpha <= 0.0) gl_Position.w = -1.0; }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; varying float vS;
        void main() { vec2 q = gl_PointCoord - 0.5; float r2 = dot(q, q) * 4.0; if (r2 > 1.0) discard;
          float b = 0.78 + 0.22 * sin(q.x * 9.0 + vS * 3.0) * sin(q.y * 8.0 - vS * 2.0); // borde algo deshilachado, no un círculo perfecto
          float a = (1.0 - r2) * (1.0 - r2) * b * vA; gl_FragColor = vec4(uCol, a); }`,
    }));
    this.spray.onBeforeRender = (r) => { const h = r.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2())).y; this.sprayU.uH.value = h; };
    this.spray.frustumCulled = false; this.spray.visible = false; this.spray.renderOrder = 2; scene.add(this.spray);
    // rayo: un trazo quebrado muy brillante y un halo alrededor
    this.boltMat = new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0x9fb0ff, fog: false, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    this.bolt = new THREE.Group(); this.bolt.visible = false; this.bolt.frustumCulled = false; scene.add(this.bolt);
    this.boltT = 6 + Math.random() * 8; this.boltLife = 0;
    this.flashEl = document.createElement('div');
    this.flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:#dfe6ff;opacity:0;mix-blend-mode:screen;z-index:3';
    document.body.appendChild(this.flashEl);
    // arco iris: un anillo de 42° alrededor del punto opuesto al sol
    const rbGeo = new THREE.RingGeometry(0.68, 0.72, 128, 1);
    this.rbMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
      vertexShader: 'varying float vR; void main(){ vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uA; varying float vR;
        void main(){ float t = (vR - 0.68) / 0.04; // de dentro (violeta) a fuera (rojo)
          vec3 c = clamp(abs(fract(0.78 * (1.0 - t) + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
          float e = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.8, t);
          gl_FragColor = vec4(c * e * uA, 1.0); }`,
    });
    this.rb = new THREE.Mesh(rbGeo, this.rbMat); this.rb.visible = false; this.rb.frustumCulled = false; this.rb.renderOrder = -1; scene.add(this.rb);
    // bancos de niebla sobre los embalses: nubes bajas, planas, que se mueven despacio con el aire
    this.mistTex = softTex(128, 14);
    this.puffs = [];
    for (let i = 0; i < (isMobile ? 26 : 44); i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.mistTex, color: 0xe8ecef, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; m.userData = { pond: null, t: 0 }; scene.add(m); this.puffs.push(m);
    }
  }
  get info() { return KINDS[this.kind]; }
  set(kind) {
    if (!KINDS[kind]) return;
    if (kind !== this.kind && this.toast) {
      if (kind === 'storm') this.toast('⛈️ Se acerca una tormenta', 'Rayos, truenos y mucho agua: las carreteras se encharcan');
      else if (kind === 'snow') this.toast('❄️ Empieza a nevar', 'Cuando cuaje, el coche patina: frena antes de las curvas');
    }
    this.kind = kind; this.timer = kind === 'snow' ? 110 + Math.random() * 90 : 160 + Math.random() * 160; // nevadas cortas
  }
  next() { this.set(ORDER[(ORDER.indexOf(this.kind) + 1) % ORDER.length]); }
  pick(hour) { this.set(this.nextKind || choose(hour, this.cold)); this.nextKind = choose((hour + 4) % 24, this.cold); }
  // temperatura: media de la estación, más calor por la tarde y frío al amanecer; las nubes lo suavizan
  #temp(hour, day) {
    if (this.dayOffFor !== day) { this.dayOffFor = day; const s = Math.sin(day * 12.9898 + 4.1) * 43758.5453; this.dayOff = ((s - Math.floor(s)) - 0.5) * 6; }
    const mean = 22 - 18 * this.cold + this.dayOff, amp = (5.5 + 3.5 * (1 - this.cold)) * (1 - 0.55 * this.cur.cloud);
    let t = mean + amp * Math.cos((hour - 16) / 24 * Math.PI * 2) - 3 * this.cur.rain - 2 * this.cur.storm;
    if (this.cur.snow > 0.2) t = Math.min(t, 1.5 - 2 * this.cur.snow);
    return t;
  }
  get forecast() {
    const i = KINDS[this.kind], w = Math.round(this.wind.speed * 3.6), tt = Math.round(this.temp);
    const extra = this.ice > 0.35 ? ' · 🧊 hielo en la calzada' : this.aqua > 0.5 ? ' · 💧 calzada encharcada' : '';
    return { title: `${i.icon} ${i.name} · ${tt} °C`, sub: `Viento ${w} km/h${extra}${this.shared ? '' : ` · Luego: ${KINDS[this.nextKind]?.name.toLowerCase() || '—'}`}` };
  }
  get label() { return `${KINDS[this.kind].icon} ${Math.round(this.temp)}°`; }
  // (3.1.16) en pausa el tiempo sigue cambiando (sin dibujar nada): cuenta atrás del cambio y nubes/lluvia que entran
  tick(dt, dayNight) {
    if (!this.shared) { this.timer -= dt; if (this.timer <= 0) this.pick(dayNight.hour); }
    const T = KINDS[this.kind], k = Math.min(1, dt / 12);
    for (const key of ['cloud', 'fog', 'rain', 'snow', 'storm']) this.cur[key] += (T[key] - this.cur[key]) * k;
  }
  update(dt, focus, dayNight, sun, hemi, sky) {
    this.dn = dayNight.n;
    if (!this.shared) { this.timer -= dt; if (this.timer <= 0) this.pick(dayNight.hour); } // en línea lo decide el servidor
    const T = KINDS[this.kind], k = Math.min(1, dt / 12);
    for (const key of ['cloud', 'fog', 'rain', 'snow', 'storm']) this.cur[key] += (T[key] - this.cur[key]) * k;
    const { cloud, fog, rain, snow, storm } = this.cur;
    this.temp = this.#temp(dayNight.hour, dayNight.day);
    // viento: sopla según el tiempo, con rachas; la dirección cambia despacio
    const W = this.wind, now = performance.now() / 1000;
    W.dir += (Math.sin(now * 0.013) * 0.5 + (Math.random() - 0.5)) * dt * 0.02;
    W.gust = Math.max(0, Math.sin(now * 0.37) * Math.sin(now * 0.11 + 1.3)) * (0.25 + 0.35 * storm);
    const wantW = T.wind * (0.8 + 0.4 * Math.sin(now * 0.004)) * (1 + W.gust);
    W.speed += (wantW - W.speed) * Math.min(1, dt * 0.3);
    W.x = Math.sin(W.dir) * W.speed; W.z = Math.cos(W.dir) * W.speed;
    // suelo: se moja rápido y se seca despacio (antes con sol y viento); la nieve cuaja poco a poco y con frío dura más
    const sunny = (1 - cloud) * clamp01(dayNight.sunDir?.y * 3 || 0);
    this.U.wet.value += ((rain > 0.3 ? 1 : 0) - this.U.wet.value) * dt * (rain > 0.3 ? 0.08 : 0.012 + 0.02 * sunny + 0.002 * W.speed);
    this.U.snow.value += ((snow > 0.4 ? 0.85 : 0) - this.U.snow.value) * dt * (snow > 0.4 ? 0.03 : 0.015 * (this.temp < 1 ? 0.12 : this.temp < 4 ? 0.5 : 1));
    // helada: con bajo cero sale escarcha, y si el suelo estaba mojado se hace hielo (placas en la calzada)
    const frostWant = rain > 0.3 || snow > 0.3 ? 0 : smooth(1.5, -2.5, this.temp) * (1 - 0.6 * cloud);
    this.U.frost.value += (frostWant - this.U.frost.value) * dt * (frostWant > this.U.frost.value ? 0.01 : 0.03);
    const iceWant = clamp01(Math.max(this.U.frost.value * 0.7, this.temp < 0 ? this.U.wet.value * 1.3 : 0));
    this.ice += (iceWant - this.ice) * dt * 0.05;
    this.aqua = this.U.wet.value * clamp01(rain * 1.2) * (0.5 + 0.5 * storm); // charcos: a mucha velocidad el coche flota
    this.grip = Math.max(0.3, 1 - 0.28 * this.U.wet.value - 0.45 * this.U.snow.value - 0.4 * this.ice);
    if (this.toast) {
      if (this.ice > 0.4 && !this.warned.ice) { this.warned.ice = true; this.toast('🧊 Hielo en la calzada', `${Math.round(this.temp)} °C: frena con suavidad y con tiempo, que el coche se va`); }
      else if (this.ice < 0.15) this.warned.ice = false;
      if (this.aqua > 0.6 && !this.warned.aqua) { this.warned.aqua = true; this.toast('💧 Calzada encharcada', 'A más de 90 km/h el coche puede flotar sobre el agua y no obedecer'); }
      else if (this.aqua < 0.2) this.warned.aqua = false;
    }
    // luz y visibilidad
    sun.intensity *= 1 - 0.65 * cloud - 0.15 * storm; hemi.intensity *= 1 - 0.25 * cloud - 0.25 * storm;
    const su = sky.material.uniforms; su.turbidity.value += cloud * 8; su.rayleigh.value *= 1 - 0.5 * cloud;
    const f = this.scene.fog, gray = new THREE.Color(0xa9b0b6).multiplyScalar((1 - 0.85 * dayNight.n) * (1 - 0.4 * storm));
    f.color.lerp(gray, Math.max(cloud * 0.6, fog));
    f.near *= 1 - 0.9 * fog; f.far = THREE.MathUtils.lerp(f.far, 120, fog * 0.9);
    this.#mist(dt, focus, dayNight, f);
    this.#lightning(dt, focus, hemi, storm, dayNight);
    this.#rainbow(dt, focus, dayNight, rain, cloud);
    this.#bolide(dt, focus, dayNight, hemi, cloud);
    // partículas alrededor de la cámara
    const ra = this.rain.geometry.attributes.position, sa = this.snow.geometry.attributes.position;
    this.rain.visible = rain > 0.02; this.snow.visible = snow > 0.02;
    this.rain.material.opacity = (0.55 + 0.15 * storm) * rain * (1 - 0.5 * dayNight.n); this.snow.material.opacity = 0.9 * snow;
    const wrap = (v, c, h) => v - c > h ? v - 2 * h : v - c < -h ? v + 2 * h : v;
    if (this.rain.visible) {
      const n = Math.floor(this.N * Math.min(1, rain * 1.2)), vy = 19 + 6 * storm, sx = W.x * 0.7, sz = W.z * 0.7, L = 0.55 + 0.25 * storm;
      const tx = -sx / vy * L, tz = -sz / vy * L; // la gota viene inclinada con el viento
      for (let i = 0; i < this.N; i++) {
        const d = this.drops; let y = d[i * 3 + 1] - dt * vy; if (y < -2) y += 32; d[i * 3 + 1] = y;
        d[i * 3] += sx * dt; d[i * 3 + 2] += sz * dt;
        const x = wrap(d[i * 3] + focus.x, focus.x, 35), z = wrap(d[i * 3 + 2] + focus.z, focus.z, 35);
        d[i * 3] = x - focus.x; d[i * 3 + 2] = z - focus.z;
        const Y = i < n ? focus.y + y : -9999;
        ra.setXYZ(i * 2, x, Y, z); ra.setXYZ(i * 2 + 1, x + 0.03 + tx, Y + L, z + 0.02 + tz);
      }
      ra.needsUpdate = true;
    }
    if (this.snow.visible) {
      const n = Math.floor(this.N * Math.min(1, snow * 1.2)), t = now, sx = W.x * 0.5, sz = W.z * 0.5;
      for (let i = 0; i < this.N; i++) {
        const d = this.flakes; let y = d[i * 3 + 1] - dt * 1.3; if (y < -2) y += 32; d[i * 3 + 1] = y;
        d[i * 3] += (Math.sin(t * 0.8 + i) * 0.4 + sx) * dt; d[i * 3 + 2] += sz * dt;
        const x = wrap(d[i * 3] + focus.x, focus.x, 35), z = wrap(d[i * 3 + 2] + focus.z, focus.z, 35);
        d[i * 3] = x - focus.x; d[i * 3 + 2] = z - focus.z;
        sa.setXYZ(i, x, i < n ? focus.y + y : -9999, z);
      }
      sa.needsUpdate = true;
    }
  }
  // ---- rayos: a lo lejos (300 m a 3 km); el trueno llega con retraso según la distancia
  #lightning(dt, focus, hemi, storm, dayNight) {
    if (this.boltLife > 0) {
      this.boltLife -= dt;
      const ph = this.boltLife, fl = ph > 0.18 ? 1 : ph > 0.12 ? 0.25 : ph > 0.05 ? 0.9 : Math.max(0, ph / 0.05) * 0.5; // parpadeo: dos o tres golpes de luz
      this.flash = fl * this.boltPow;
      this.bolt.visible = ph > 0.02 && !this.inside;
      this.boltMat.opacity = fl; this.haloMat.opacity = 0.35 * fl;
      if (this.boltLife <= 0) this.bolt.visible = false;
    } else this.flash = 0;
    if (storm > 0.6 && focus.y > -500) {
      this.boltT -= dt;
      if (this.boltT <= 0) { this.boltT = 5 + Math.random() * 12 / storm; this.#strike(focus); }
    }
    const fl = this.inside ? this.flash * 0.25 : this.flash;
    hemi.intensity += 3.5 * fl * (0.4 + 0.6 * dayNight.n);
    const o = (fl * (0.1 + 0.28 * dayNight.n)).toFixed(3); if (this.flashEl.style.opacity !== o) this.flashEl.style.opacity = o;
  }
  #strike(focus) {
    const a = Math.random() * Math.PI * 2, d = 300 + Math.random() * 2700, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
    const gy = this.ground ? this.ground(x, z) : 0, top = gy + 700 + Math.random() * 300;
    for (const m of this.bolt.children) m.geometry.dispose();
    this.bolt.clear();
    const branch = (x0, y0, z0, y1, jag, r, depth) => {
      const pts = [new THREE.Vector3(x0, y0, z0)]; let px = x0, pz = z0;
      const steps = 14 + Math.floor(Math.random() * 8);
      for (let i = 1; i <= steps; i++) {
        const y = y0 + (y1 - y0) * i / steps; px += (Math.random() - 0.5) * jag; pz += (Math.random() - 0.5) * jag;
        if (i === steps && depth === 0) { px = x; pz = z; }
        pts.push(new THREE.Vector3(px, y, pz));
        if (depth < 2 && Math.random() < 0.18) branch(px, y, pz, y - (y0 - y1) * (0.15 + Math.random() * 0.2), jag * 0.8, r * 0.6, depth + 1);
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0);
      this.bolt.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, r, 4, false), this.boltMat));
      if (depth === 0) this.bolt.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length, r * 4, 6, false), this.haloMat));
    };
    branch(x + (Math.random() - 0.5) * 200, top, z + (Math.random() - 0.5) * 200, gy, 60, 2 + d / 300, 0); // grueso para que se vea a kilómetros
    this.boltLife = 0.32; this.boltPow = 0.45 + 0.55 * (1 - d / 3000);
    this.thunder?.(d, this.inside);
  }
  // ---- arco iris: al escampar con el sol bajo y detrás de ti
  #rainbow(dt, focus, dayNight, rain, cloud) {
    if (rain > 0.5) this.wasRain = 1; else this.wasRain = Math.max(0, this.wasRain - dt / 150);
    const sd = dayNight.sunDir, elev = sd ? Math.asin(Math.max(-1, Math.min(1, sd.y))) * 57.3 : -1;
    const want = this.wasRain > 0 && rain < 0.35 && cloud < 0.75 && elev > 3 && elev < 40 && !this.inside ? smooth(0, 0.4, this.wasRain) * (1 - smooth(0.15, 0.35, rain)) * smooth(3, 8, elev) : 0;
    this.rainbow += (want - this.rainbow) * Math.min(1, dt * 0.3);
    this.rb.visible = this.rainbow > 0.01;
    if (!this.rb.visible) return;
    const D = 1400, R = D / Math.cos(42 / 57.3) * Math.sin(42 / 57.3) / 0.7; // el anillo (radio 0,7) abarca 42°
    this.rb.position.set(focus.x - sd.x * D, focus.y - sd.y * D, focus.z - sd.z * D);
    this.rb.scale.setScalar(R); this.rb.lookAt(focus);
    this.rbMat.uniforms.uA.value = 0.26 * this.rainbow;
  }
  // ---- niebla de embalse: de madrugada y por la mañana, con calma, sobre todo en otoño e invierno y tras llover
  #mist(dt, focus, dayNight, fog) {
    const ponds = this.outer?.ponds || [], h = dayNight.hour;
    if (this.mistDay !== dayNight.day) { this.mistDay = dayNight.day; this.mistLuck = Math.random() < 0.35 + 0.5 * this.cold ? 1 : 0.25; }
    const morning = smooth(3.5, 6, h) * (1 - smooth(9.5, 12, h)), night = h > 21 || h < 3.5 ? 0.35 : 0;
    const want = ponds.length && !this.inside ? clamp01(Math.max(morning, night) * (0.35 + 0.65 * this.cold) * this.mistLuck * (1 - smooth(3, 7, this.wind.speed)) * (1 - this.cur.rain * 0.7) + 0.5 * this.cur.fog) : 0;
    this.mist += (want - this.mist) * Math.min(1, dt * 0.05);
    // ¿estamos junto a un embalse? la niebla se espesa al acercarse y al bajar a la orilla
    let near = null, nd = 1e9;
    for (const p of ponds) { const dx = Math.max(p.x0 - focus.x, 0, focus.x - p.x1), dz = Math.max(p.z0 - focus.z, 0, focus.z - p.z1), d = Math.hypot(dx, dz); if (d < nd) { nd = d; near = p; } }
    if (this.mist > 0.02 && near) {
      const k = this.mist * (1 - smooth(150, 700, nd)) * (1 - smooth(20, 70, focus.y - near.y));
      if (k > 0.01) { fog.color.lerp(new THREE.Color(0xc4cad0).multiplyScalar(1 - 0.85 * dayNight.n), k * 0.8); fog.near *= 1 - 0.85 * k; fog.far = THREE.MathUtils.lerp(fog.far, 180, k * 0.85); }
    }
    const show = this.mist > 0.03;
    for (const s of this.puffs) {
      const u = s.userData;
      if (!show) { s.visible = false; u.pond = null; continue; }
      // recolocar las nubecillas que quedan lejos o se han ido de la lámina de agua
      const far = !u.pond || Math.hypot(s.position.x - focus.x, s.position.z - focus.z) > 1100 || this.outer.waterAt(s.position.x, s.position.z) == null;
      if (far && Math.random() < 0.2) {
        const cands = ponds.filter(p => Math.max(p.x0 - focus.x, 0, focus.x - p.x1) < 1000 && Math.max(p.z0 - focus.z, 0, focus.z - p.z1) < 1000);
        u.pond = null; s.visible = false;
        if (cands.length) {
          const p = cands[Math.floor(Math.random() * cands.length)];
          for (let t = 0; t < 6; t++) {
            const x = p.x0 + Math.random() * (p.x1 - p.x0), z = p.z0 + Math.random() * (p.z1 - p.z0);
            if (Math.hypot(x - focus.x, z - focus.z) < 1050 && this.outer.waterAt(x, z) != null) {
              const w = 40 + Math.random() * 70; s.scale.set(w, w * (0.16 + Math.random() * 0.1), 1);
              s.position.set(x, p.y + 1 + Math.random() * 5, z); u.pond = p; u.t = 0; u.a = 0.5 + Math.random() * 0.5; s.visible = true; break;
            }
          }
        }
      }
      if (!u.pond) continue;
      u.t = Math.min(1, u.t + dt / 6);
      s.position.x += this.wind.x * 0.25 * dt; s.position.z += this.wind.z * 0.25 * dt;
      const dc = Math.hypot(s.position.x - focus.x, s.position.y - focus.y, s.position.z - focus.z);
      s.material.opacity = this.mist * u.a * u.t * 0.75 * smooth(8, 45, dc) * (1 - 0.6 * dayNight.n);
    }
  }
  // ---- agua que levantan las ruedas: neblina tras las ruedas traseras (más larga y espesa cuanto más deprisa) y gotitas.
  // Solo con la calzada mojada (no con nieve) y solo en carretera: el coche que conduces por un camino o el campo no la levanta
  splash(dt, cars, focus) {
    const wet = this.U.wet.value * (1 - this.U.snow.value), P = this.sprayP, V = this.sprayV, Lf = this.sprayL, M = this.sprayM, S = this.sprayN;
    const S0 = this.sprayS0, S1 = this.sprayS1, A0 = this.sprayA, K = this.sprayK, R2 = this.isMobile ? 3600 : 6400;
    const w = Math.max(0, Math.min(1, (wet - 0.15) / 0.55));
    const put = (x, y, z, vx, vy, vz, life, s0, s1, a, k) => {
      const i = this.sprayI = (this.sprayI + 1) % S;
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz;
      Lf[i] = M[i] = life; S0[i] = s0; S1[i] = s1; A0[i] = a; K[i] = k;
    };
    if (w > 0 && !this.inside) for (const c of cars) {
      if (c.boat || c.plane || c.off || c.burnt) continue;
      const v = Math.abs(c.speed || 0); if (v < 6 || c.pos.distanceToSquared(focus) > R2) continue;
      // ruedas traseras del modelo (una vez por coche): posición local x, z y radio
      let W = c._sprayW;
      if (!W) {
        const ws = c.mesh?.userData?.wheels || [];
        W = c._sprayW = ws.filter(q => !q.front && q.pivot?.position).map(q => [q.pivot.position.x, q.pivot.position.z, q.R || 0.35]);
        if (!W.length) W.push([-0.75, -1.3, 0.35], [0.75, -1.3, 0.35]);
      }
      const sc = c.s || 1, fx = Math.sin(c.heading), fz = Math.cos(c.heading), dir = Math.sign(c.speed), vx = fx * c.speed, vz = fz * c.speed;
      const kv = Math.min(1, (v - 6) / 22);  // 22 km/h → nada; 100 km/h → plena
      // neblina: unas pocas nubecillas por rueda y segundo, que crecen y se quedan atrás
      const nm = (4 + 34 * kv) * w * dt * (this.isMobile ? 0.6 : 1);
      // gotitas: más con más agua, también algo despacio
      const nd = (4 + 14 * kv) * w * dt * (this.isMobile ? 0.5 : 1);
      for (const [lx, lz, R] of W) {
        const out = Math.sign(lx) || 1, wx = c.pos.x + (fz * lx + fx * lz) * sc, wz = c.pos.z + (-fx * lx + fz * lz) * sc, y = c.pos.y + 0.12 * sc;
        const back = -dir * R * sc; // detrás del contacto con el suelo
        let m = Math.floor(nm) + (Math.random() < nm % 1 ? 1 : 0);
        while (m-- > 0) {
          const j = Math.random();
          // sale con parte de la velocidad del coche (el aire la frena enseguida), algo hacia fuera y hacia arriba
          put(wx + fx * back + (Math.random() - 0.5) * 0.3, y + R * sc * 0.4, wz + fz * back + (Math.random() - 0.5) * 0.3,
            vx * (0.45 + 0.2 * j) + fz * out * (0.4 + Math.random() * 0.6), 0.3 + Math.random() * 0.6 + kv * 0.5, vz * (0.45 + 0.2 * j) - fx * out * (0.4 + Math.random() * 0.6),
            0.8 + kv * 1.0 + Math.random() * 0.4, (0.5 + R) * sc, (1.4 + kv * 2.4) * sc + Math.random() * 0.4, (0.08 + 0.12 * kv) * (0.6 + 0.4 * w), 0);
        }
        m = Math.floor(nd) + (Math.random() < nd % 1 ? 1 : 0);
        while (m-- > 0) {
          const u = 0.6 + Math.random() * 0.4;
          put(wx + fx * back * 0.6, y + R * sc * (0.3 + Math.random() * 0.8), wz + fz * back * 0.6,
            vx * 0.7 * u + fz * out * Math.random() * 1.2, 1.2 + Math.random() * (1.5 + v * 0.06), vz * 0.7 * u - fx * out * Math.random() * 1.2,
            0.35 + Math.random() * 0.3, 0.05, 0.11, 0.55, 1);
        }
      }
    }
    let any = false;
    const g = this.spray.geometry, a = g.attributes.position, sz = g.attributes.aSize.array, al = g.attributes.aAlpha.array;
    const wx = this.wind.x * 0.5, wz = this.wind.z * 0.5;
    for (let i = 0; i < S; i++) {
      if (Lf[i] <= 0) { if (al[i] !== 0) { al[i] = 0; a.setXYZ(i, 0, -9999, 0); any = true; } continue; }
      any = true; Lf[i] -= dt; const t = 1 - Math.max(0, Lf[i]) / M[i], j = i * 3;
      if (K[i] === 0) {
        // neblina: el aire la frena hasta el viento, sube un poco y se va hinchando y aclarando
        const dr = Math.exp(-3.2 * dt);
        V[j] = wx + (V[j] - wx) * dr; V[j + 2] = wz + (V[j + 2] - wz) * dr; V[j + 1] = 0.05 + (V[j + 1] - 0.05) * Math.exp(-2.5 * dt);
        sz[i] = S0[i] + (S1[i] - S0[i]) * Math.sqrt(t);
        al[i] = A0[i] * Math.min(1, t * 14) * (1 - t) * (1 - t * 0.5);
      } else {
        // gotas: caen y el aire las frena un poco
        const dr = Math.exp(-1.2 * dt); V[j] *= dr; V[j + 2] *= dr; V[j + 1] -= 9.8 * dt;
        sz[i] = S0[i] + (S1[i] - S0[i]) * t; al[i] = A0[i] * (1 - t);
      }
      P[j] += V[j] * dt; P[j + 1] = Math.max(P[j + 1] + V[j + 1] * dt, -9000); P[j + 2] += V[j + 2] * dt;
      a.setXYZ(i, P[j], P[j + 1], P[j + 2]);
    }
    // color: gris claro de día, oscuro de noche (no brilla sola)
    const n = this.dn || 0; this.sprayU.uCol.value.setRGB(0.80 - 0.6 * n, 0.83 - 0.6 * n, 0.86 - 0.58 * n);
    this.spray.visible = any;
    if (any) { a.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true; }
  }
  // ---- bólido (o estrella fugaz grande): de repente, en noches despejadas. Cruza una parte del cielo dejando estela,
  // brilla cada vez más, se rompe en trozos al final y alumbra el paisaje un instante
  shootingStar(big = Math.random() < 0.35, focus = null) {
    if (this.fb) return;
    const th = Math.random() * Math.PI * 2, el = (big ? 0.25 : 0.4) + Math.random() * 0.6, D = 2600;
    const p = new THREE.Vector3(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el)).multiplyScalar(D);
    const side = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th)).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    const dir = side.addScaledVector(new THREE.Vector3(0, -1, 0), big ? 0.35 + Math.random() * 0.35 : 0.25 + Math.random() * 0.4).normalize();
    this.fb = { big, p, dir, v: big ? 520 + Math.random() * 200 : 1500 + Math.random() * 600, t: 0, life: big ? 3.2 + Math.random() * 2.2 : 0.7 + Math.random() * 0.5,
      size: big ? 44 : 12, trail: [], frags: [], hue: big && Math.random() < 0.85 ? 'green' : 'white', st: 0 }; // (2.0, Darío) casi siempre azul verdoso, como quemando otros compuestos
    if (big && this.toast) setTimeout(() => this.toast?.('☄️ ¡Un bólido!', 'Una roca del espacio ardiendo al entrar en la atmósfera. Pide un deseo'), 600);
  }
  #bolide(dt, focus, dayNight, hemi, cloud) {
    const sprites = this.fbSprites;
    const ok = dayNight.n > 0.8 && cloud < 0.3 && !this.inside && focus.y > -500;
    if (ok && !this.fb) { this.fbT -= dt; if (this.fbT <= 0) { this.fbT = 50 + Math.random() * 150; this.shootingStar(Math.random() < 0.45); } }
    const f = this.fb;
    if (!f) return;
    f.t += dt; const k = f.t / f.life;
    if (k < 1) { f.p.addScaledVector(f.dir, f.v * dt); if ((f.st -= dt) <= 0) { f.st = f.big ? 0.035 : 0.02; f.trail.unshift({ p: f.p.clone(), a: 1, age: 0 }); } }
    // brillo: sube, da un fogonazo al final (cuando se rompe) y se apaga
    const flare = k < 1 ? (0.35 + 0.65 * k) * (k > 0.82 ? 1 + 1.6 * Math.sin((k - 0.82) / 0.18 * Math.PI) : 1) : 0;
    if (f.big && k >= 0.9 && !f.broke) { f.broke = true; for (let i = 0; i < 7; i++) f.frags.push({ p: f.p.clone(), v: f.dir.clone().multiplyScalar(f.v * (0.6 + Math.random() * 0.35)).add(new THREE.Vector3((Math.random() - 0.5) * 90, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 90)), a: 1, s: 6 + Math.random() * 10 }); }
    // (2.0) la estela se queda 2-3 s en el cielo y se va diluyendo poco a poco: se ensancha y pierde brillo
    const maxTrail = f.big ? 95 : 30; if (f.trail.length > maxTrail) f.trail.length = maxTrail;
    for (const q of f.trail) { q.age += dt; q.a -= dt * (f.big ? 0.36 : 1.6); }
    for (const q of f.frags) { q.p.addScaledVector(q.v, dt); q.a -= dt * 0.7; }
    let i = 0;
    const put = (pos, size, op, color) => { if (i >= sprites.length || op <= 0.01) return; const s = sprites[i++]; s.visible = true; s.position.copy(focus).add(pos); s.scale.setScalar(size); s.material.opacity = Math.min(1, op); s.material.color.setHex(color); };
    const headC = f.hue === 'green' ? 0xc8fff0 : 0xfff6e0, G = f.hue === 'green';
    if (k < 1) { put(f.p, f.size * (1 + flare), 1, headC); put(f.p, f.size * 3.4 * (0.6 + flare), 0.42 * flare, G ? 0x3cffc8 : 0xffe0a0); put(f.p, f.size * 7 * (0.5 + flare), 0.12 * flare, G ? 0x2aa8ff : 0xffc080); }
    f.trail.forEach((q, n) => { const u = Math.min(1, q.age / 2.8), wide = 0.8 + u * 1.6; put(q.p, f.size * wide * (n < 3 ? 0.9 : 0.6), q.a * (f.big ? 0.7 : 0.55) * (1 - u * 0.5), G ? (u < 0.15 ? 0xd8fff4 : u < 0.5 ? 0x48f0c0 : 0x3f8fd0) : (u < 0.15 ? 0xfff0c0 : u < 0.5 ? 0xffb050 : 0xa05030)); });
    for (const q of f.frags) put(q.p, q.s, q.a, G ? 0x9affe0 : 0xffc060);
    for (; i < sprites.length; i++) if (sprites[i].visible) sprites[i].visible = false;
    // alumbra el campo: un bólido grande se nota en el suelo y en las fachadas
    if (f.big && k < 1) { const L = flare * 0.9; hemi.intensity += L; const o = (L * 0.08).toFixed(3); if (this.flash < 0.01 && this.flashEl.style.opacity !== o) this.flashEl.style.opacity = o; }
    else if (f.big && this.flash < 0.01 && this.flashEl.style.opacity !== '0') this.flashEl.style.opacity = '0';
    if (k >= 1 && f.trail.every(q => q.a <= 0) && f.frags.every(q => q.a <= 0)) { this.fb = null; for (const s of sprites) s.visible = false; }
  }
  get raining() { return this.cur.rain > 0.25 || this.cur.snow > 0.3; }
}
