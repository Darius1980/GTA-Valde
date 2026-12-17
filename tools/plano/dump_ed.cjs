// (3.1.18) Saca del juego los edificios que pone él mismo (gasolineras, concesionario, depósito, nave de grano,
// aeródromos, estaciones, bares...) para dibujarlos en el plano: data/valde/plano_ed.json -> DATA.ed (build_web.py).
// Uso: npx vite build && php -S 127.0.0.1:8098 -t dist &  node tools/plano/dump_ed.cjs
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  p.on('pageerror', e => console.error('ERR', e.message));
  await p.goto('http://127.0.0.1:8098/index.html?ir=0,0,0');
  await p.waitForFunction(() => window.__game && window.__game.shops && window.__game.granja, null, { timeout: 240000 });
  await p.waitForTimeout(5000);
  const out = await p.evaluate(() => {
    const G = window.__game, V = G.camera.position.constructor, R = v => Math.round(v * 10) / 10;
    const carObjs = new Set(); for (const c of G.cars || []) { if (c.mesh) carObjs.add(c.mesh); if (c.group) carObjs.add(c.group); }
    const meshes = o => { let n = 0; o.traverse(c => { if (c.isMesh) n++; }); return n; };
    const near = (x, z, r, min) => { let best = null, bd = r; for (const o of G.scene.children) { if (o.type !== 'Group' || carObjs.has(o)) continue; const d = Math.hypot(o.position.x - x, o.position.z - z); if (d < bd && meshes(o) >= min) { bd = d; best = o; } } return best; };
    const fp = (g) => { // rectángulo en planta del grupo, en su propio giro
      const pos = g.position.clone(), rot = g.rotation.y; g.position.set(0, 0, 0); g.rotation.y = 0; g.updateMatrixWorld(true);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const v = new V();
      g.traverse(c => { if (!c.isMesh || !c.visible || c.material?.transparent) return; c.geometry.boundingBox || c.geometry.computeBoundingBox(); const bb = c.geometry.boundingBox;
        for (const X of [bb.min.x, bb.max.x]) for (const Y of [bb.min.y, bb.max.y]) for (const Z of [bb.min.z, bb.max.z]) { v.set(X, Y, Z).applyMatrix4(c.matrixWorld); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } });
      g.position.copy(pos); g.rotation.y = rot; g.updateMatrixWorld(true);
      if (!isFinite(x0) || x1 - x0 > 150 || z1 - z0 > 150) return null;
      const c = Math.cos(rot), s = Math.sin(rot);
      return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [R(pos.x + x * c + z * s), R(pos.z - x * s + z * c)]);
    };
    const rect = (x, z, h, w, d) => { const c = Math.cos(h), s = Math.sin(h); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [R(x + a * c + b * s), R(z - a * s + b * c)]); };
    const ed = [], add = (k, n, x, z, p) => ed.push(p ? { k, n, x: R(x), z: R(z), p } : { k, n, x: R(x), z: R(z) });
    const S = (o) => o && [R(o.x ?? o.position.x), R(o.z ?? o.position.z), Math.round((o.h ?? o.rotation.y) * 1000) / 1000]; // origen y giro del edificio en el juego (para moverlo y girarlo en el plano)
    for (const f of G.shops.flags) { const g = near(f[0], f[1], f[2] === 'shop' ? 8 : 6, f[2] === 'shop' ? 3 : 5); add(f[2] === 'shop' ? 'concesionario' : 'gasolinera', f[2] === 'shop' ? 'Concesionario' : f[3], f[0], f[1], g && fp(g)); ed[ed.length - 1].s = f[2] === 'shop' ? S(G.shops.yard) : S(g); }
    const ds = G.deposito.site; if (ds) { add('deposito', 'Depósito municipal', ds.x, ds.z, rect(ds.x, ds.z, ds.h, 14, 18)); ed[ed.length - 1].s = S(ds); }
    for (const f of G.taller.flags) { const g = near(f[0], f[1], 4, 5); add('taller', 'Taller de Otero', f[0], f[1], g && fp(g)); ed[ed.length - 1].s = S(G.taller.site); }
    for (const [o, k, n] of [[G.granja.shop, 'agro', 'Agro Valde (semillas)'], [G.granja.coop, 'cooperativa', 'Cooperativa del Tera (almacén de grano)']]) if (o) { const s = o.site, g = near(s.x, s.z, 3, 5); add(k, n, s.x, s.z, g && fp(g)); ed[ed.length - 1].s = S(s); }
    for (const pl of G.planes || []) { const f = pl.f, hx = f.ax + f.ux * 85 + f.nx * (f.w / 2 + 44), hz = f.az + f.uz * 85 + f.nz * (f.w / 2 + 44), h = Math.atan2(f.ux, f.uz);
      const P = (u, v) => [R(f.ax + f.ux * u + f.nx * v), R(f.az + f.uz * u + f.nz * v)];
      add('aerodromo', 'Aeródromo' + (f.name ? ' de ' + f.name : ' de Valde'), hx, hz, rect(hx, hz, h, 19, 23)); ed[ed.length - 1].r = [P(0, -f.w / 2), P(f.L, -f.w / 2), P(f.L, f.w / 2), P(0, f.w / 2)]; }
    for (const f of G.interiors.flags) add(f[2] === 'church' ? 'iglesia' : f[2] === 'bar' ? 'bar' : 'tienda', f[3].replace(/^\p{Extended_Pictographic}️?\s*/u, ''), f[0], f[1]);
    for (const f of G.locales.flags) if (/Local en venta/.test(f[3])) add('local', 'Local en venta', f[0], f[1]);
    for (const st of G.rail?.stations || []) { const x = st.x ?? st.c?.[0] ?? st.p?.[0], z = st.z ?? st.c?.[1] ?? st.p?.[1]; if (x != null) add('estacion', 'Estación' + (st.name ? ' de ' + st.name : ''), x, z); }
    if (G.jobs.farm) { add('granja', 'Granja (trabajo de la leche)', ...G.jobs.farm.slice ? G.jobs.farm : [G.jobs.farm.x, G.jobs.farm.z]); ed[ed.length - 1].ref = 'leche'; ed[ed.length - 1].s = [+G.jobs.farm[0].toFixed(1), +G.jobs.farm[1].toFixed(1), 0]; }
    if (G.jobs.post) { add('correo', 'Correos', ...(G.jobs.post.slice ? G.jobs.post : [G.jobs.post.x, G.jobs.post.z])); ed[ed.length - 1].ref = 'correo'; ed[ed.length - 1].s = [+G.jobs.post[0].toFixed(1), +G.jobs.post[1].toFixed(1), 0]; } // (3.2.57) se pueden mover desde el plano
    for (const c of G.race?.centers || []) if (c.f && Math.max(Math.abs(c.f.x), Math.abs(c.f.z)) < 21800) { const f = c.f; add('competicion', 'Centro de competición de ' + c.name, f.x, f.z, rect(f.x, f.z, f.h, 22, 36)); Object.assign(ed[ed.length - 1], { ref: 'comp:' + c.full, s: [R(f.x), R(f.z), Math.round(f.h * 1000) / 1000] }); } // (3.3.28) explanadas de los centros de competición
    const RF = { concesionario: 'shop', deposito: 'dep', taller: 'taller', agro: 'agro', cooperativa: 'cooperativa' }; for (const e of ed) { if (e.k === 'gasolinera') e.ref = e.n === 'Gasolinera' ? 'gas' : 'gas:' + e.n; else if (RF[e.k]) e.ref = RF[e.k]; } // los que se pueden mover (plano.json 'sitios')
    return { ed, st0: G.rail?.stations?.[0] && Object.keys(G.rail.stations[0]), farm: G.jobs.farm, post: G.jobs.post };
  });
  fs.writeFileSync(path.join(__dirname, '../../data/valde/plano_ed.json'), JSON.stringify(out.ed)); console.log(out.ed.length, 'edificios');
  await b.close();
})();
