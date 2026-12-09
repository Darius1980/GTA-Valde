// (1.99, Darío) Depósito municipal de coches: un coche tuyo que dejas tirado por ahí (sin garaje al que llevarlo) se lo
// lleva la grúa al depósito al rato. Te avisan, tienes que ir a buscarlo y pagar la multa por abandono, que sube cada
// día que pasa sin recogerlo. Los coches que no son de nadie (robados y dejados) vuelven solos a su sitio.
import * as THREE from 'three';
import { beam } from './missions.js';
import { textTex } from './models.js';
import { SPEC } from './car.js';

export const DEPOSIT_AFTER = 20 * 60; // segundos tirado lejos de ti antes de que se lo lleve la grúa
const BASE = 60, PER_DAY = 30; // multa: 60 € y 30 € más por cada día sin recogerlo
const mat = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

export class Deposito {
  constructor({ scene, world, site, spawnVehicle, wallet, toast, sound, saved }) {
    Object.assign(this, { scene, world, spawnVehicle, wallet, toast, sound });
    this.list = Array.isArray(saved) ? saved : [];
    this.site = site; if (!site) return;
    const T = world.terrain, g = new THREE.Group(); g.position.set(site.x, T.height(site.x, site.z), site.z); g.rotation.y = site.h;
    // explanada de grava con valla de malla y cartel
    const pg = new THREE.PlaneGeometry(14, 18, 7, 9); pg.rotateX(-Math.PI / 2); const pa = pg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const lx = pa.getX(i), lz = pa.getZ(i); pa.setY(i, T.height(site.x + Math.cos(site.h) * lx + Math.sin(site.h) * lz, site.z - Math.sin(site.h) * lx + Math.cos(site.h) * lz) - g.position.y + 0.06); }
    pg.computeVertexNormals();
    const ground = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x7a7268, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); ground.receiveShadow = true; g.add(ground);
    const post = mat(0x6d7378, 0.5, 0.5), net = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const fence = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3));
      for (let i = 0; i <= n; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2, 6), post); p.position.set(x0 + (x1 - x0) * i / n, 1, z0 + (z1 - z0) * i / n); g.add(p); }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.9), net); m.position.set((x0 + x1) / 2, 1, (z0 + z1) / 2); m.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); g.add(m);
    };
    fence(-7, -9, 7, -9); fence(-7, -9, -7, 9); fence(7, -9, 7, 9); fence(-7, 9, -2.5, 9); fence(2.5, 9, 7, 9); // entrada delante
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(5, 1), new THREE.MeshStandardMaterial({ map: textTex('🚛 DEPÓSITO MUNICIPAL', '#b8321f', '#ffffff', 512, 102), roughness: 0.6, side: THREE.DoubleSide }));
    sm.position.set(0, 2.6, 9); g.add(sm); for (const x of [-2.5, 2.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.1, 0.15), post); p.position.set(x, 1.55, 9); g.add(p); }
    scene.add(g);
    const at = (lx, lz) => [site.x + Math.cos(site.h) * lx + Math.sin(site.h) * lz, site.z - Math.sin(site.h) * lx + Math.cos(site.h) * lz];
    this.door = at(0, 11.5); this.slots = [at(-3.5, 3), at(3.5, 3), at(-3.5, -4), at(3.5, -4)];
    this.marker = beam(0xb8321f); this.marker.scale.set(0.9, 0.35, 0.9); this.marker.position.set(this.door[0], T.height(...this.door), this.door[1]); scene.add(this.marker);
    this.marker.visible = true; this.k = 0; this.notifyT = 9; // al empezar la partida, aviso si tienes coches allí
  }
  fine(e) { if (e.free) return 0; return BASE + PER_DAY * Math.floor((Date.now() - e.since) / 86400e3); }
  get flags() { return this.site ? [[this.door[0], this.door[1], 'deposito', `🚛 Depósito municipal${this.list.length ? ` (${this.list.length} coche${this.list.length > 1 ? 's' : ''} tuyo${this.list.length > 1 ? 's' : ''})` : ''}`]] : []; }
  // la grúa se lleva un coche tuyo
  add(c, why) {
    if (!this.site) return false;
    this.list.push({ kind: c.kind, color: c.color, fuel: +(c.fuel ?? 1).toFixed(3), health: Math.round(c.health ?? 100), pp: c.papeles ? 1 : 0, tune: c.tune || 0, deco: c.deco || null, radio: c.radio ?? null, since: Date.now(), ...(why === 'siniestro' ? { free: 1 } : {}) });
    const name = SPEC[c.kind]?.name.toLowerCase() || 'coche';
    if (why === 'siniestro') { this.toast('🚛 La grúa', `No tienes sitio libre en tus garajes: los restos de tu ${name} están en el depósito municipal (marca roja del mapa). Recógelo gratis y arréglalo en el taller de Otero`); this.sound?.('fail'); return true; } // (3.2.56)
    this.toast('🚛 Tu coche, al depósito', `${why === 'concesionario' ? 'Lo dejaste en el concesionario' : 'Llevaba mucho rato abandonado'}: la grúa ha llevado tu ${name} al depósito municipal (marca roja del mapa). Multa por abandono: ${BASE} € y ${PER_DAY} € más por cada día sin recogerlo`);
    this.sound?.('fail'); return true;
  }
  update(dt, player, driving) {
    this.offer = null; if (!this.site) return '';
    if (this.notifyT > 0 && (this.notifyT -= dt) <= 0 && this.list.length) { const e = this.list[0]; this.toast('🚛 Coche pendiente de recoger', `Tienes ${this.list.length > 1 ? this.list.length + ' coches' : 'un coche'} en el depósito municipal. Multa de ${this.fine(e)} € y sube cada día`); }
    if (driving || !this.list.length) return '';
    if (Math.hypot(player.pos.x - this.door[0], player.pos.z - this.door[1]) > 3.5) return '';
    const e = this.list[this.k % this.list.length], f = this.fine(e), name = SPEC[e.kind]?.name.toLowerCase() || 'coche';
    this.offer = { id: 'deposito', text: `🚛 Recoger tu ${name}: ${f ? `multa ${f} €` : 'gratis (siniestro)'}${this.list.length > 1 ? ` (tienes ${this.list.length} allí)` : ''}`, go: () => {
      if (this.wallet.money < f) { this.toast('🚛 No te llega', `La multa son ${f} € y tienes ${this.wallet.money} €`); this.sound?.('fail'); return; }
      this.wallet.money -= f; this.list.splice(this.list.indexOf(e), 1);
      const [x, z] = this.slots[Math.floor(Math.random() * this.slots.length)], c = this.spawnVehicle(e.kind, e.color, x, z, this.site.h + Math.PI);
      c.owned = true; c.papeles = e.pp !== 0; c.fuel = e.fuel ?? 1; c.tune = e.tune || 0; c.radio = e.radio ?? undefined; if (e.deco) c.setDeco?.(e.deco); if (e.health < 100) c.damage?.(100 - e.health, 0, 1.8);
      this.toast(`🚛 ${SPEC[e.kind]?.name || 'Coche'} recogido`, `${f ? `-${f} €. ` : ''}Está dentro del depósito: llévatelo`); this.sound?.('ok'); this.onTake?.(c);
    } };
    return `🚛 Depósito: ${this.list.length} coche${this.list.length > 1 ? 's' : ''} tuyo${this.list.length > 1 ? 's' : ''}`;
  }
}
