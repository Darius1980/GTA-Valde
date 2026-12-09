import * as THREE from 'three';
import { makeCharacter, animateCharacter } from './models.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.mesh = makeCharacter({ long: false }); this.scale = world.personScale || 1; this.mesh.scale.setScalar(this.scale);
    this.pos = new THREE.Vector3(); this.vy = 0; this.heading = 0; this.speed = 0; this.grounded = true;
    this.inCar = null; this.crouch = false; this.cr = 0; // (1.99) agachado: más despacio y los animales te ven menos
  }
  update(dt, input, camYaw) {
    const { terrain, colliders, cars } = this.world;
    const a = input.axes();
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let mx = fx * a.y + rx * a.x, mz = fz * a.y + rz * a.x;
    if (this.fling) { mx = mz = 0; } // por los aires: no se controla
    const mag = Math.min(1, Math.hypot(mx, mz));
    const target = mag > 0.12 ? (this.crouch ? 0.85 : input.run && !this.tired ? 5.5 : 1.6) * mag : 0;
    this.speed += (target - this.speed) * Math.min(1, dt * 8);
    if (mag > 0.12) {
      const h = Math.atan2(mx, mz); let d = h - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 12);
    }
    const x0 = this.pos.x, z0 = this.pos.z;
    this.pos.x += Math.sin(this.heading) * this.speed * dt; this.pos.z += Math.cos(this.heading) * this.speed * dt;
    const F = this.fling;
    if (F) { // arrollado: vuela, da vueltas y rueda por el suelo hasta pararse
      F.t += dt; this.pos.x += F.vx * dt; this.pos.z += F.vz * dt;
      const k = this.grounded ? Math.exp(-dt * 5) : Math.exp(-dt * 0.3); F.vx *= k; F.vz *= k; F.spin *= this.grounded ? Math.exp(-dt * 4) : 1; F.rot += F.spin * dt;
      if (this.grounded && F.t > 0.5 && Math.hypot(F.vx, F.vz) < 0.6) { this.fling = null; this.mesh.rotation.x = this.mesh.rotation.z = 0; }
    }
    colliders.resolve(this.pos, 0.35);
    if (this.hitCool > 0) this.hitCool -= dt;
    for (const c of cars) {
      // (3.2.57, Darío: «si un coche te atropella que te baje la vida, que el personaje sea atropellable») un coche que va
      // a más de 10 km/h te lanza por los aires y te quita vida según lo rápido que iba
      if (!this.fling && !(this.hitCool > 0) && c !== this.inCar && Math.abs(c.speed) > 3 && c.overlaps(this.pos, 0.35)) {
        const v = Math.abs(c.speed), sg = Math.sign(c.speed), fx = Math.sin(c.heading) * sg, fz = Math.cos(c.heading) * sg, ox = this.pos.x - c.pos.x, oz = this.pos.z - c.pos.z, od = Math.hypot(ox, oz) || 1;
        this.fling = { vx: fx * v * 0.8 + ox / od * 2, vz: fz * v * 0.8 + oz / od * 2, t: 0, rot: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (4 + v * 0.3) };
        this.vy = 2.5 + v * 0.25; this.grounded = false; this.pos.y += 0.2; this.speed = 0; this.hitCool = 1.5; this.onHit?.(v, c);
      }
      c.pushOut(this.pos, 0.35);
    }

    const gy = terrain.height(this.pos.x, this.pos.z, this.pos.y);
    if (this.grounded && this.crouch && input.wasPressed('Space', 'btn:jump')) this.crouch = false; // saltar te levanta
    else if (this.grounded && (input.wasPressed('Space', 'btn:jump'))) {
      // delante un muro bajo o una roca: salta lo justo para pasar por encima (hasta 1,6 m)
      const ax = this.pos.x + Math.sin(this.heading) * 0.9, az = this.pos.z + Math.cos(this.heading) * 0.9, top = colliders.lowTop?.(ax, az, 0.8), up = top === null || top === undefined ? 0 : top - this.pos.y;
      this.vy = up > 0.4 && up < 1.7 ? Math.sqrt(30 * (up + 0.35)) : 4.8; this.grounded = false;
    }
    this.vy -= 15 * dt; this.pos.y += this.vy * dt;
    if (this.pos.y <= gy) { this.pos.y = gy; this.vy = 0; this.grounded = true; }
    else if (this.grounded && this.pos.y - gy < 0.4) this.pos.y = gy; // pegado a la pendiente al bajar
    else this.grounded = false;

    this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.heading;
    if (this.fling) { this.mesh.rotation.x = this.fling.rot; this.mesh.position.y += 0.4 * this.scale * Math.abs(Math.sin(this.fling.rot)); } // girando sobre sí mismo
    else if (this.mesh.rotation.x) this.mesh.rotation.x = 0;
    // (2.1, Darío: «sigue moviendo los brazos como si corriera») se anima con lo que avanza de verdad: contra una pared
    // o un coche no se mueve, y antes seguía con los brazos de correr
    const real = dt > 0 ? Math.hypot(this.pos.x - x0, this.pos.z - z0) / dt : 0;
    this.animV = (this.animV ?? 0) + (Math.min(Math.abs(this.speed), real) - (this.animV ?? 0)) * Math.min(1, dt * 10);
    if (!this.fling && real < Math.abs(this.speed) * 0.3) this.speed *= Math.exp(-dt * 6);
    animateCharacter(this.mesh, (this.animV < 0.08 ? 0 : this.animV) / this.scale, dt, !this.grounded);
    // agachado: rodillas dobladas, cadera baja y el cuerpo echado hacia delante
    this.cr += ((this.crouch && !this.fling ? 1 : 0) - this.cr) * Math.min(1, dt * 8);
    if (this.cr > 0.01) { const p = this.mesh.userData.parts, k = this.cr;
      p.hips.position.y -= 0.38 * k; p.lHip.rotation.x -= 1.05 * k; p.rHip.rotation.x -= 1.05 * k; p.lKnee.rotation.x += 1.6 * k; p.rKnee.rotation.x += 1.6 * k; p.torso.rotation.x += 0.45 * k; }
  }
  // el tren te lanza: hacia donde va y hacia fuera de la vía, hacia arriba
  launch(dirX, dirZ, sideX, sideZ) {
    const v = 20 + Math.random() * 6, sv = 8 + Math.random() * 4;
    this.fling = { vx: dirX * v + sideX * sv, vz: dirZ * v + sideZ * sv, t: 0, rot: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 4) };
    this.vy = 10 + Math.random() * 3; this.grounded = false; this.pos.y += 0.3; this.speed = 0; this.heading = Math.atan2(dirX, dirZ);
  }
  enterCar(car) { this.inCar = car; this.mesh.visible = false; }
  exitCar(car) {
    this.inCar = null; this.mesh.visible = true;
    // se baja por el lado libre: ni dentro de un edificio ni al otro lado de una pared (izquierda, derecha, detrás, delante)
    const C = this.world.colliders, sn = Math.sin(car.heading), cs = Math.cos(car.heading), cx = car.pos.x, cz = car.pos.z;
    const o = 0.6 + car.s, L = 1.2 + 2.2 * car.s;
    const tries = [[cs, -sn, o], [-cs, sn, o], [-sn, -cs, L], [sn, cs, L], [cs, -sn, o + 1.5], [-cs, sn, o + 1.5], [-sn, -cs, L + 2]];
    let ok = false;
    for (const [dx, dz, d] of tries) {
      const x = cx + dx * d, z = cz + dz * d;
      if (C.inside(x, z) || C.raycast(cx, cz, x + dx * 0.4, z + dz * 0.4, null) < 1) continue;
      this.pos.set(x, 0, z); C.resolve(this.pos, 0.35);
      if (!C.inside(this.pos.x, this.pos.z)) { ok = true; break; }
    }
    if (!ok) { this.pos.set(cx + cs * o, 0, cz - sn * o); C.resolve(this.pos, 0.35); C.expel(this.pos, 0.35); }
    this.pos.y = this.world.terrain.height(this.pos.x, this.pos.z);
    this.heading = car.heading; this.speed = 0;
  }
}
