// Molinos eólicos puestos por Darío en el plano: torre de 150 m hasta el buje y palas de 86 m.
// Se ven desde lejos (niebla más suave que el resto), giran despacio y de noche llevan la baliza roja.
import { reflejoAuto, reflejo } from './reflejos.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HUB = 150, BLADE = 86, HUB_R = 2.2, RPM = 11, YAW = Math.PI / 2; // el rotor mira al oeste (viento de poniente)

// la niebla de estas piezas empieza y acaba más lejos: un molino se ve a varios kilómetros
function farFog(m, k = 2.6) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
  float fogF = smoothstep( fogNear * ${k.toFixed(1)}, fogFar * ${k.toFixed(1)}, vFogDepth );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogF );
#endif`);
  };
  return m;
}

function bladeGeometry() {
  // pala: perfil ancho junto al buje que se estrecha hasta la punta, algo torcida
  const g = new THREE.BoxGeometry(1, BLADE, 1, 1, 12, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / BLADE + 0.5, chord = 4.2 * (1 - t) ** 0.8 + 0.7 * t, thick = 1.6 * (1 - t) + 0.25 * t;
    const x = p.getX(i) * chord, z = p.getZ(i) * thick, tw = (1 - t) * 0.35;
    p.setXYZ(i, x * Math.cos(tw) - z * Math.sin(tw) + (p.getX(i) > 0 ? 0.6 * (1 - t) : 0), p.getY(i) + BLADE / 2 + HUB_R * 0.6, x * Math.sin(tw) + z * Math.cos(tw));
  }
  g.computeVertexNormals(); return g;
}

const _v = new THREE.Vector3();
export class Molinos {
  constructor(list, terrain, colliders) {
    this.group = new THREE.Group(); this.list = []; this.t = 0;
    if (!list?.length) return;
    const white = reflejo(farFog(new THREE.MeshStandardMaterial({ color: 0xeef0f0, roughness: 0.55, metalness: 0.05 })), 'pintura', 0.6); // (3.3.77) fibra pintada, algo brillante
    const grey = farFog(new THREE.MeshStandardMaterial({ color: 0xb8bcbe, roughness: 0.8 }));
    // torre troncocónica, góndola y zapata de hormigón
    const tower = new THREE.CylinderGeometry(1.6, 3.0, HUB + 2, 20, 1, true); tower.translate(0, (HUB + 2) / 2 - 2, 0);
    const nac = new THREE.BoxGeometry(4.2, 4.4, 14); nac.translate(0, HUB + 0.6, 4.5);
    const nacTop = new THREE.CylinderGeometry(2.1, 2.1, 14, 16, 1); nacTop.rotateX(Math.PI / 2); nacTop.translate(0, HUB + 2.8, 4.5);
    const yawRing = new THREE.CylinderGeometry(1.9, 1.9, 1, 16); yawRing.translate(0, HUB - 1.6, 1.5);
    const towerGeo = mergeGeometries([tower, nac, nacTop, yawRing]);
    const base = new THREE.CylinderGeometry(9, 10, 1.2, 24); base.translate(0, -0.3, 0);
    // rotor: buje (morro redondeado) y tres palas, en el plano XY; gira alrededor de Z
    const nose = new THREE.SphereGeometry(HUB_R + 0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); nose.rotateX(-Math.PI / 2); nose.scale(1, 1, 1.6); nose.translate(0, 0, -1.2);
    const hubC = new THREE.CylinderGeometry(HUB_R + 0.4, HUB_R + 0.4, 2.4, 16); hubC.rotateX(Math.PI / 2);
    const b0 = bladeGeometry(), blades = [0, 1, 2].map(k => b0.clone().rotateZ(k * Math.PI * 2 / 3));
    const rotorGeo = mergeGeometries([nose.toNonIndexed(), hubC.toNonIndexed(), ...blades.map(b => b.toNonIndexed())]);
    // baliza roja de noche (encima de la góndola)
    this.lightMat = new THREE.MeshBasicMaterial({ color: 0xff2015, fog: false, transparent: true });
    const lampGeo = new THREE.SphereGeometry(1.1, 10, 8);
    // resplandor de la baliza: un halo rojo que se ve aunque el molino esté a kilómetros
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cg = cv.getContext('2d'), gr = cg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,90,70,1)'); gr.addColorStop(0.18, 'rgba(255,30,20,0.85)'); gr.addColorStop(0.5, 'rgba(255,0,0,0.18)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); cg.fillStyle = gr; cg.fillRect(0, 0, 64, 64);
    this.glowMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
    this.glows = [];
    for (const [x, z] of list) {
      const y = terrain.ground(x, z), yaw = YAW + Math.sin(x * 0.013 + z * 0.021) * 0.12;
      const root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = yaw;
      const tw = new THREE.Mesh(towerGeo, white); tw.castShadow = true; root.add(tw);
      const bs = new THREE.Mesh(base, grey); bs.receiveShadow = true; root.add(bs);
      const rotor = new THREE.Mesh(rotorGeo, white); rotor.position.set(0, HUB, -3.4); rotor.rotation.z = Math.random() * 6.28; rotor.castShadow = true; root.add(rotor);
      const lamp = new THREE.Mesh(lampGeo, this.lightMat); lamp.position.set(0, HUB + 5.4, 8); root.add(lamp);
      const glow = new THREE.Sprite(this.glowMat); glow.position.copy(lamp.position); glow.renderOrder = 2; root.add(glow); this.glows.push(glow);
      for (const o of [tw, bs, rotor, lamp]) o.frustumCulled = true;
      this.group.add(root);
      // el rotor, en coordenadas del mundo: centro y eje (hacia donde mira)
      const ax = -Math.sin(yaw), az = -Math.cos(yaw);
      this.list.push({ x, z, y, rotor, hub: new THREE.Vector3(x + ax * 3.4, y + HUB, z + az * 3.4), ax, az, speed: (RPM / 60) * Math.PI * 2 * (0.9 + 0.2 * Math.random()) });
      // la torre es un obstáculo en el suelo: un octógono de 3 m
      if (colliders) { const pts = []; for (let k = 0; k < 8; k++) pts.push([x + 3.1 * Math.cos(k * Math.PI / 4), z + 3.1 * Math.sin(k * Math.PI / 4)]);
        for (let k = 0; k < 8; k++) colliders.addSegment(pts[k][0], pts[k][1], pts[(k + 1) % 8][0], pts[(k + 1) % 8][1], 'building');
        colliders.addArea?.(pts); }
    }
    this.cartel(list, terrain, colliders);
  }
  // Cartel grande de protesta (lo pidió Darío) junto al molino más cercano a Val, mirando hacia el pueblo
  cartel(list, terrain, colliders) {
    const [mx, mz] = list.reduce((a, b) => Math.hypot(b[0], b[1]) < Math.hypot(a[0], a[1]) ? b : a);
    const d = Math.hypot(mx, mz) || 1, ux = -mx / d, uz = -mz / d; // hacia Val
    const x = mx + ux * 45, z = mz + uz * 45, W = 18, H = 9, LEG = 4;
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d');
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#c0161b'; g.lineWidth = 22; g.strokeRect(11, 11, 1002, 490);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1b1b1b'; g.font = 'bold 54px Valde, system-ui, sans-serif';
    g.fillText('Estos son los molinos que el', 512, 92); g.fillText('Ayto. de Otero quiere implantar.', 512, 160);
    g.fillStyle = '#c0161b'; g.font = 'bold 84px Valde, system-ui, sans-serif'; g.fillText('¡¡¡NO AL PROYECTO', 512, 300); g.fillText('EÓLICO!!!', 512, 400);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const root = new THREE.Group(), y = Math.min(terrain.ground(x - 6, z), terrain.ground(x + 6, z), terrain.ground(x, z - 6), terrain.ground(x, z + 6));
    root.position.set(x, y, z); root.rotation.y = Math.atan2(ux, uz);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    face.position.set(0, LEG + 1 + H / 2, 0.16); root.add(face);
    const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H + 0.4, 0.3), reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x6e7378, roughness: 0.7, metalness: 0.3 })));
    back.position.set(0, LEG + 1 + H / 2, 0); back.castShadow = true; root.add(back);
    const postM = reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: 0.6, metalness: 0.4 }));
    for (const px of [-W / 3, W / 3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, LEG + 1 + H + 1, 0.5), postM); post.position.set(px, (LEG + H) / 2, -0.4); post.castShadow = true; root.add(post);
      if (colliders) { const c = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y), wx = x + px * c, wz = z - px * sn, r = 0.4;
        colliders.addSegment(wx - r, wz - r, wx + r, wz - r, 'building'); colliders.addSegment(wx + r, wz - r, wx + r, wz + r, 'building');
        colliders.addSegment(wx + r, wz + r, wx - r, wz + r, 'building'); colliders.addSegment(wx - r, wz + r, wx - r, wz - r, 'building'); } }
    this.group.add(root); this.sign = { x, z, y };
  }
  // giro de las palas (sentido horario visto de frente) y la baliza que parpadea de noche, todas a la vez
  update(dt, night = 0, camera = null) {
    if (!this.list.length) return;
    this.t += dt;
    // (1.55) giran según el viento: paradas con calma (menos de 3 m/s), a tope con 11 m/s o más; en tormenta muy fuerte se frenan por seguridad
    const w = this.wind ?? 7, want = w < 3 ? 0 : w > 22 ? 0.3 : Math.min(1, (w - 3) / 8);
    this.windK = (this.windK ?? want) + (want - (this.windK ?? want)) * Math.min(1, dt * 0.15);
    for (const m of this.list) m.rotor.rotation.z -= m.speed * this.windK * dt;
    // pulso de baliza: sube, se mantiene y se apaga despacio cada 2 s, todos los molinos a la vez
    const ph = this.t % 2, k = ph < 0.25 ? ph / 0.25 : ph < 0.75 ? 1 : ph < 1.25 ? 1 - (ph - 0.75) / 0.5 : 0, lit = night > 0.3;
    const a = lit ? k * k * (3 - 2 * k) : 0;
    this.lightMat.visible = this.glowMat.visible = a > 0.01; this.lightMat.opacity = a; this.glowMat.opacity = a;
    if (a > 0.01 && camera) for (const gl of this.glows) { const d = camera.position.distanceTo(gl.getWorldPosition(_v)); gl.scale.setScalar(Math.max(12, d * 0.03)); }
  }
  // ¿un punto (la avioneta) choca con un molino? devuelve el motivo o null
  hit(p) {
    for (const m of this.list) {
      const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
      if (d > BLADE + 10) continue;
      if (d < 4 && p.y < m.y + HUB + 3) return 'Te has estrellado contra la torre de un molino';
      // dentro del disco del rotor: cerca del plano de giro y a menos de una pala del buje
      const hx = p.x - m.hub.x, hy = p.y - m.hub.y, hz = p.z - m.hub.z, along = hx * m.ax + hz * m.az;
      if (Math.abs(along) < 4 && Math.hypot(hx - m.ax * along, hy, hz - m.az * along) < BLADE + HUB_R) return 'Te han dado las palas de un molino';
    }
    return null;
  }
}
