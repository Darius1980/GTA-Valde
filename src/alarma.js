// (1.58) Alarma de los coches aparcados: si coges uno que no es tuyo, pita y le parpadean los faros un rato.
// Si mientras suena hay una patrulla de la Guardia Civil cerca (o pasa una por el pueblo), va a por ti.
const DUR = 25; // segundos que suena

export class CarAlarms {
  constructor({ engine, police, toast }) {
    Object.assign(this, { engine, police, toast });
    this.list = []; this.t = 0;
  }
  // ¿salta la alarma al subirse? solo coches aparcados de otros (no los tuyos, ni los que ya cogiste, ni el del principio)
  enter(c) {
    if (c.owned || c.starter || c.alarmDone || c.ai || c.boat || c.kind === 'tractor' || c.kind === 'moto') { c.alarmDone = true; return; }
    c.alarmDone = true; // un coche ya forzado no vuelve a sonar
    if (Math.random() < 0.15) return; // alguno no tiene alarma
    const a = { c, t: 0, phase: 0, called: false, at: 0 };
    // ¿hay Guardia Civil cerca? una patrulla o un control a menos de 350 m va seguro; si no, a veces pasa una por allí
    const p = this.police, near = (p.units || []).some(u => !u.leaving && u.pos.distanceTo(c.pos) < 350) || (p.cars || []).some(u => u.radarCar && u.pos.distanceTo(c.pos) < 350);
    a.callAt = near ? 2 + Math.random() * 2 : Math.random() < 0.35 ? 6 + Math.random() * 10 : Infinity;
    this.list.push(a);
    this.toast('🚨 ¡Salta la alarma!', 'El coche no es tuyo: pita y parpadea. Si la Guardia Civil está cerca, irá a por ti');
    this.#sound(a);
  }
  #sound(a) {
    const ctx = this.engine.ctx; if (!ctx) return;
    // bocina de alarma: dos tonos cuadrados filtrados que se encienden y apagan
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 2400;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = o2.type = 'square'; o1.frequency.value = 415; o2.frequency.value = 520;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(ctx.destination); o1.start(); o2.start();
    a.snd = { g, o: [o1, o2] };
  }
  #stop(a) {
    if (a.snd) { const ctx = this.engine.ctx, t = ctx.currentTime; a.snd.g.gain.setTargetAtTime(0, t, 0.05); for (const o of a.snd.o) o.stop(t + 0.3); a.snd = null; }
    const u = a.c.mesh.userData; if (u.lightMat) { u.lightMat.emissiveIntensity = 0.5; u.rearMat.emissiveIntensity = 0.6; }
    this.list.splice(this.list.indexOf(a), 1);
  }
  get active() { return this.list.length > 0; }
  // listener: posición de la cámara (para el volumen); va después de setLights para que el parpadeo mande
  update(dt, lis) {
    for (const a of [...this.list]) {
      a.t += dt;
      if (a.t > DUR || a.c.burnt) { this.#stop(a); continue; }
      const on = (a.t / 0.42 | 0) % 2 === 0, u = a.c.mesh.userData;
      if (u.lightMat) { u.lightMat.emissiveIntensity = on ? 6 : 0.3; u.rearMat.emissiveIntensity = on ? 5 : 0.4; }
      if (a.snd) {
        const d = Math.hypot(a.c.pos.x - lis.x, a.c.pos.z - lis.z), vol = Math.max(0, 1 - d / 220) ** 1.5 * 0.09;
        a.snd.g.gain.setTargetAtTime(on ? vol : 0, this.engine.ctx.currentTime, 0.015);
        const k = (a.t / 0.84 | 0) % 2 ? 1 : 1.12; a.snd.o[0].frequency.value = 415 * k; a.snd.o[1].frequency.value = 520 * k;
      }
      if (!a.called && a.t > a.callAt) {
        a.called = true;
        this.police.report('robo', a.c);
      }
    }
  }
  clear() { for (const a of [...this.list]) this.#stop(a); }
}
