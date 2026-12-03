// Ambiente: sol con halo, estrellas, nubes en capas, bandadas de pájaros lejanos, hojas que arrastra el viento y clima (lluvia, nevada, calima).
// Todo es decorado sin colisión que sigue a la cámara; main.js llama a actualizar() en cada fotograma.
import * as THREE from "/juegos/_vendor/three.module.min.js";

const R = (a, b) => a + Math.random() * (b - a);
function texturaHalo() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,250,225,1)"); gr.addColorStop(0.13, "rgba(255,240,190,.95)"); gr.addColorStop(0.2, "rgba(255,225,160,.4)"); gr.addColorStop(1, "rgba(255,220,150,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Colores de lo que lleva el viento, por bioma y estación
const COLOR_VIENTO = { bosque: [0xf2b8d0, 0xc8923a], desierto: [0xe9cd9b, 0xe9cd9b], pantano: [0xe8f0e0, 0xb8b890], mar: [0xdfe8ea, 0xdfe8ea] };

export function crearAmbiente(escena) {
  const grupo = new THREE.Group(); escena.add(grupo);
  // Sol con halo
  const sol = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaHalo(), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending })); sol.scale.setScalar(260); sol.renderOrder = -1; grupo.add(sol);
  // Estrellas
  const ep = []; for (let i = 0; i < 420; i++) { const a = R(0, 6.283), y = R(0.08, 1), r = Math.sqrt(1 - y * y); ep.push(Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute(ep, 3));
  const estrellas = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xeaf2ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false })); estrellas.renderOrder = -1; grupo.add(estrellas);
  // Nubes facetadas en dos capas
  const matNube = new THREE.MeshLambertMaterial({ color: 0xf4efe2, flatShading: true, fog: false }), geoNube = new THREE.IcosahedronGeometry(1, 0), nubes = [], CAMPO = 1500;
  for (let i = 0; i < 26; i++) { const g = new THREE.Group(), n = 3 + Math.floor(R(0, 3)), e = R(14, 30) * (i % 2 ? 1.5 : 1);
    for (let j = 0; j < n; j++) { const m = new THREE.Mesh(geoNube, matNube); m.scale.set(e * R(0.8, 1.5), e * R(0.3, 0.5), e * R(0.7, 1.2)); m.position.set((j - n / 2) * e * 1.1, R(-2, 2), R(-e, e) * 0.4); m.rotation.y = R(0, 6); g.add(m); }
    g.userData = { x: R(-CAMPO / 2, CAMPO / 2), z: R(-CAMPO / 2, CAMPO / 2), y: i % 2 ? R(210, 260) : R(140, 175), v: i % 2 ? 0.6 : 1 }; nubes.push(g); grupo.add(g); }
  // Bandadas de pájaros lejanos: puntas de flecha en formación, muy arriba
  const matAve = new THREE.MeshBasicMaterial({ color: 0x1b2135, fog: false, side: THREE.DoubleSide }), bandadas = [];
  for (let b = 0; b < 3; b++) { const pos = [], n = 7 + b * 2;
    for (let i = 0; i < n; i++) { const fila = Math.ceil(i / 2), lado = i % 2 ? 1 : -1, ox = -fila * 3.2, oz = lado * fila * 2.6;
      pos.push(ox + 1.4, 0, oz, ox - 0.5, 0.25, oz - 1.5, ox - 0.1, 0, oz, ox + 1.4, 0, oz, ox - 0.1, 0, oz, ox - 0.5, 0.25, oz + 1.5); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, matAve); m.frustumCulled = false; m.userData = { x: 0, z: 0, y: 150, a: 0, vivo: false, espera: R(1, 4) + b * 5 }; bandadas.push(m); grupo.add(m); }
  // Hojas (o arena, o pelusa) que arrastra el viento: planos pequeños que caen girando (v3; antes eran puntos cuadrados)
  const NP = 110, pp = new Float32Array(NP * 3), pv = [], pr = []; for (let i = 0; i < NP; i++) { pp[i * 3] = R(-22, 22); pp[i * 3 + 1] = R(0, 9); pp[i * 3 + 2] = R(-22, 22); pv.push(R(0.6, 1.4)); pr.push([R(0, 6), R(0, 6), R(1.5, 4)]); }
  const geoHoja = new THREE.BufferGeometry(); geoHoja.setAttribute("position", new THREE.Float32BufferAttribute([-0.07, 0, 0, 0, 0, 0.045, 0.08, 0, 0, -0.07, 0, 0, 0.08, 0, 0, 0, 0, -0.045], 3));
  const matP = new THREE.MeshBasicMaterial({ color: 0xf2b8d0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), viento = new THREE.InstancedMesh(geoHoja, matP, NP); viento.frustumCulled = false; escena.add(viento);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  // Clima (v3): lluvia, nevada o calima alrededor de la cámara
  const NC = 380, cp = new Float32Array(NC * 3), cv = []; for (let i = 0; i < NC; i++) { cp[i * 3] = R(-16, 16); cp[i * 3 + 1] = R(-2, 14); cp[i * 3 + 2] = R(-16, 16); cv.push(R(0.7, 1.3)); }
  const matC = new THREE.MeshBasicMaterial({ color: 0xcfe0ee, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }), clima = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), matC, NC); clima.frustumCulled = false; clima.renderOrder = 5; escena.add(clima);
  let fuerzaClima = 0, tipoClima = null;
  const cP = new THREE.Color();
  let t = 0;
  return {
    lanzarAves() { bandadas[0].userData.espera = 0; bandadas[0].userData.vivo = false; bandadas[0].userData.cerca = true; }, // gancho de prueba: una bandada ya, sin esperar su turno
    get aves() { return bandadas.filter(b => b.userData.vivo).map(b => [b.userData.x, b.userData.y, b.userData.z]); },
    get avesVisibles() { return bandadas.filter(b => b.userData.vivo).length; }, get particulas() { return matP.opacity; },
    get clima() { return tipoClima; }, get fuerzaClima() { return fuerzaClima; }, get copos() { return tipoClima === "nevada" ? Math.round(NC * fuerzaClima) : 0; }, get hojas() { return NP; },
    // o: { camara, centro, viento: {x, z, f}, dia (0..1), alturaSol (-1..1), dirSol: Vector3, bioma, fria, hojas (0..1), activo }
    actualizar(dt, o) {
      t += dt; const c = o.camara.position;
      sol.position.copy(c).addScaledVector(o.dirSol, 850); sol.material.opacity = Math.min(1, Math.max(0, o.alturaSol * 4 + 0.3)) * (o.cueva ? 0 : 1); sol.material.color.setHex(o.fria ? 0xf0f2ff : 0xffffff);
      estrellas.position.copy(c); estrellas.material.opacity = Math.max(0, 1 - o.dia * 2.2) * (o.cueva ? 0 : 1); estrellas.rotation.y = t * 0.004;
      matNube.color.setRGB(0.18 + 0.78 * o.dia, 0.2 + 0.74 * o.dia, 0.26 + 0.62 * o.dia);
      for (const g of nubes) { const u = g.userData; u.x += o.viento.x * (3 + 5 * o.viento.f) * u.v * dt; u.z += o.viento.z * (3 + 5 * o.viento.f) * u.v * dt;
        let dx = u.x - c.x, dz = u.z - c.z; if (dx > CAMPO / 2) u.x -= CAMPO; else if (dx < -CAMPO / 2) u.x += CAMPO; if (dz > CAMPO / 2) u.z -= CAMPO; else if (dz < -CAMPO / 2) u.z += CAMPO;
        g.position.set(u.x, u.y, u.z); g.visible = !o.cueva; }
      for (const m of bandadas) { const u = m.userData;
        if (!u.vivo) { u.espera -= dt; m.visible = false; if (u.espera <= 0 && o.dia > 0.3) { u.a = R(0, 6.283); const lejos = u.cerca ? 230 : 430; u.x = c.x - Math.cos(u.a) * lejos + R(-120, 120) * (u.cerca ? 0.3 : 1); u.z = c.z - Math.sin(u.a) * lejos + R(-120, 120) * (u.cerca ? 0.3 : 1); u.y = c.y + (u.cerca ? R(60, 80) : R(95, 170)); u.cerca = false; u.vivo = true; } continue; }
        u.x += Math.cos(u.a) * 15 * dt; u.z += Math.sin(u.a) * 15 * dt; m.position.set(u.x, u.y + Math.sin(t * 0.7 + u.a) * 2, u.z); m.rotation.y = -u.a; m.visible = !o.cueva;
        if (Math.hypot(u.x - c.x, u.z - c.z) > 640) { u.vivo = false; u.espera = R(10, 30); } }
      // Viento: hojas, arena, pétalos o pelusa según el bioma; al llegar la estación fría caen más hojas
      const col = (COLOR_VIENTO[o.bioma] || COLOR_VIENTO.bosque)[o.fria ? 1 : 0], quiere = o.activo && !o.cueva ? (o.bioma === "mar" ? 0.25 : 0.55 + 0.4 * o.viento.f) * (0.35 + 0.65 * o.dia) + o.hojas * 0.4 : 0;
      matP.opacity += (Math.min(1, quiere) - matP.opacity) * Math.min(1, dt * 1.5); cP.setHex(o.hojas > 0.1 && o.bioma === "bosque" ? 0xd08a30 : col); matP.color.lerp(cP, Math.min(1, dt * 2));
      const vx = o.viento.x * (2.5 + 7 * o.viento.f), vz = o.viento.z * (2.5 + 7 * o.viento.f), cae = o.bioma === "desierto" ? 0.15 : 0.7 + o.hojas, esc = o.bioma === "desierto" ? 0.45 : 1.25;
      for (let i = 0; i < NP; i++) { const k = pv[i], g = pr[i]; pp[i * 3] += vx * k * dt + Math.sin(t * 2 + i) * 0.6 * dt; pp[i * 3 + 2] += vz * k * dt + Math.cos(t * 1.7 + i * 2) * 0.6 * dt; pp[i * 3 + 1] -= cae * k * dt;
        if (pp[i * 3] > 22) pp[i * 3] -= 44; else if (pp[i * 3] < -22) pp[i * 3] += 44; if (pp[i * 3 + 2] > 22) pp[i * 3 + 2] -= 44; else if (pp[i * 3 + 2] < -22) pp[i * 3 + 2] += 44; if (pp[i * 3 + 1] < -1) pp[i * 3 + 1] = R(5, 10);
        _e.set(g[0] + t * g[2], g[1] + t * g[2] * 0.7, t * g[2] * 0.4); _m.compose(_p.set(o.centro.x + pp[i * 3], o.centro.y + pp[i * 3 + 1], o.centro.z + pp[i * 3 + 2]), _q.setFromEuler(_e), _s.setScalar(esc)); viento.setMatrixAt(i, _m); }
      viento.instanceMatrix.needsUpdate = true;
      // Clima: la fuerza sube y baja suave; cada tipo tiene su forma, su color y su caída
      const quiereC = o.clima && !o.cueva ? 1 : 0; if (o.clima) tipoClima = o.clima; fuerzaClima += (quiereC - fuerzaClima) * Math.min(1, dt * 0.8); if (fuerzaClima < 0.02 && !o.clima) tipoClima = null;
      matC.opacity = fuerzaClima * (tipoClima === "lluvia" ? 0.5 : tipoClima === "nevada" ? 0.9 : 0.55); clima.visible = fuerzaClima > 0.02;
      if (clima.visible) { const ll = tipoClima === "lluvia", nv = tipoClima === "nevada"; matC.color.setHex(ll ? 0xbcd4e8 : nv ? 0xffffff : 0xe9cd9b);
        const cy = ll ? 17 : nv ? 1.3 : 0.25, hx = o.viento.x * (ll ? 3 : nv ? 1.6 : 9), hz = o.viento.z * (ll ? 3 : nv ? 1.6 : 9);
        _s.set(ll ? 0.018 : nv ? 0.06 : 0.05, ll ? 0.55 : nv ? 0.06 : 0.05, 1); _q.copy(o.camara.quaternion);
        for (let i = 0; i < NC; i++) { const k = cv[i]; cp[i * 3] += hx * k * dt + (nv ? Math.sin(t * 1.3 + i) * 0.5 * dt : 0); cp[i * 3 + 2] += hz * k * dt + (nv ? Math.cos(t * 1.1 + i * 3) * 0.5 * dt : 0); cp[i * 3 + 1] -= cy * k * dt;
          if (cp[i * 3 + 1] < -2) cp[i * 3 + 1] += 16; if (cp[i * 3] > 16) cp[i * 3] -= 32; else if (cp[i * 3] < -16) cp[i * 3] += 32; if (cp[i * 3 + 2] > 16) cp[i * 3 + 2] -= 32; else if (cp[i * 3 + 2] < -16) cp[i * 3 + 2] += 32;
          _m.compose(_p.set(c.x + cp[i * 3], c.y - 4 + cp[i * 3 + 1], c.z + cp[i * 3 + 2]), _q, _s); clima.setMatrixAt(i, _m); }
        clima.instanceMatrix.needsUpdate = true; }
    },
  };
}
