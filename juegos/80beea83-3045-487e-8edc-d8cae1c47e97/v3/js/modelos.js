// Modelos low-poly por código (protagonista, viajeros, enemigos, jefes, decorado).
// Estilo: ver ESTILO.md — caras planas, dos tonos, contorno marrón oscuro en personajes.
import * as THREE from "/juegos/_vendor/three.module.min.js";
import { precargarGLB, hayGLB, instanciar } from "./glb.js";

export const PAL = {
  crema: 0xeaddc0, cielo: 0xa3cadb, gris: 0xa9abaa, oliva: 0x6c694e,
  arena: 0xdbae77, marAzul: 0x1e7087, verde: 0x446339, verdeOsc: 0x27432b,
  pino: 0x083e30, turquesa: 0x19bd9b, esmeralda: 0x105f42, noche: 0x082d1e,
  azulClaro: 0x6ca6b9, piedra: 0x8f8260, marron: 0x4c3a35, tinta: 0x1b2135,
};

const cacheMat = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!cacheMat.has(k)) cacheMat.set(k, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...o }));
  return cacheMat.get(k);
}
// Follaje según la estación: los materiales verdes de la vegetación viran a ocre en la estación fría (k de 0 a 1). Los pinos no cambian.
const OCRE = new THREE.Color(0xa07a3a);
export function tintarFollaje(k) {
  for (const m of cacheMat.values()) {
    if (m.userData.hoja === undefined) { const c = m.color, hx = c.getHex(); m.userData.orig = c.clone(); m.userData.hoja = c.g > c.r * 1.15 && c.g > c.b * 1.05 && ((hx >> 16) & 255) > 0x28 && !(m.emissiveIntensity > 0 && m.emissive.getHex()); }
    if (m.userData.hoja) m.color.copy(m.userData.orig).lerp(OCRE, k * 0.72);
  }
}
const MAT_CONTORNO = new THREE.MeshBasicMaterial({ color: PAL.tinta, side: THREE.BackSide });

// RNG determinista
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
// Desplaza vértices para el aspecto facetado irregular
function jit(geo, a, seed = 1) {
  const r = rng(seed * 9973 + 7), p = geo.attributes.position, m = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i).toFixed(3) + "," + p.getY(i).toFixed(3) + "," + p.getZ(i).toFixed(3);
    if (!m.has(k)) m.set(k, [(r() - .5) * a, (r() - .5) * a, (r() - .5) * a]);
    const d = m.get(k); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals(); return geo;
}
// Malla con contorno (casco invertido)
function M(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s, borde = 0.017, sombra = true, o } = {}) {
  const m = new THREE.Mesh(geo, typeof color === "number" ? mat(color, o) : color);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (s) m.scale.set(...(Array.isArray(s) ? s : [s, s, s]));
  m.castShadow = sombra; m.receiveShadow = true;
  if (borde > 0) {
    const c = new THREE.Mesh(geo, MAT_CONTORNO);
    geo.computeBoundingSphere(); const r = geo.boundingSphere.radius || 1;
    const f = 1 + borde / r; c.scale.set(f, f, f); c.position.copy(geo.boundingSphere.center).multiplyScalar(1 - f);
    m.add(c);
  }
  return m;
}
const G = {
  caja: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cil: (rt, rb, h, n = 7) => new THREE.CylinderGeometry(rt, rb, h, n),
  esf: (r, w = 7, h = 5, ...rest) => new THREE.SphereGeometry(r, w, h, ...rest),
  cono: (r, h, n = 6) => new THREE.ConeGeometry(r, h, n),
  ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  dod: (r) => new THREE.DodecahedronGeometry(r, 0),
};
function grp(x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); return g; }

// ---------------------------------------------------------------- HUMANOIDE
// Protagonista según la hoja: pelo castaño rojizo en punta, camisa crema, chaleco de cuero,
// cinturón con hebilla plateada, pantalón marino, botas altas con vuelta, guantes sin dedos,
// mochila grande con saco enrollado y brújula dorada al cinto. Mira hacia +Z. Origen en los pies.
export const ASPECTO_HEROE = {
  piel: 0xffd2aa, pielSombra: 0xe8a880, pelo: 0x93512f, peloClaro: 0xb86c40, ojos: 0x3a5c86,
  camisa: 0xf6eedc, chaleco: 0x86583c, chalecoOsc: 0x64402a, chalecoInt: 0xa39a8c, cinturon: 0x3e2a1e, faja: 0x7d92a8, hebilla: 0xa9b8c8,
  pantalon: 0x4c5476, botas: 0x744630, botasVuelta: 0x94664a, botasPuntera: 0x58341f, guantes: 0x6a4430,
  mochila: 0x7e5236, mochilaOsc: 0x5e3c26, saco: 0xe6cc94, brujula: 0xd9a63a,
  pelo_estilo: "puntas", mochila_grande: true, capucha: null, barba: null, turbante: null, tunica: null, escala: 1,
};

export function crearHumano(a = ASPECTO_HEROE) {
  a = { ...ASPECTO_HEROE, ...a };
  const H = !!a.heroe, hc = H ? 1.18 : 0.84; // el héroe: piernas largas y cabeza pequeña (~6,5 cabezas, proporción de la hoja)
  if (H) { // tonos propios del héroe (no se tocan en ASPECTO_HEROE para no cambiar a los viajeros que heredan)
    const D = ASPECTO_HEROE, propio = { pantalon: 0x3f3a5a, pelo: 0x7c4028, peloClaro: 0x9e5733, ojos: 0x2e4a78 };
    for (const k in propio) if (a[k] === D[k]) a[k] = propio[k];
  }
  const raiz = grp(); raiz.name = "humano";
  const cuerpo = grp(0, 0, 0); raiz.add(cuerpo);
  const caderas = grp(0, hc, 0); cuerpo.add(caderas);
  const R = {};
  // Piernas (pivote en la cadera, solapan bajo el cinturón)
  for (const lado of [-1, 1]) {
    const p = grp((H ? 0.127 : 0.115) * lado, 0.02, 0); caderas.add(p);
    p.add(M(jit(G.cil(H ? 0.168 : 0.135, H ? 0.15 : 0.115, 0.5), 0.014, lado + 3), a.pantalon, { y: -0.24 })); p.scale.y = 0.88 * hc / 0.84; if (H) { p.scale.x = 1.0; p.scale.z = 1.05; }
    const rod = grp(0, -0.46, 0); p.add(rod);
    if (H) rod.add(M(jit(G.cil(0.15, 0.17, 0.21), 0.012, lado + 8), a.pantalon, { y: -0.045 })); // pernera holgada que abomba sobre la bota
    else rod.add(M(jit(G.cil(0.112, 0.128, 0.22), 0.01, lado + 8), a.pantalon, { y: -0.05 })); // pernera abombada metida en la bota
    rod.add(M(jit(G.cil(0.118, 0.108, 0.3, 8), 0.01, 5), a.botas, { y: -0.3 }));
    if (H) rod.add(M(G.cil(0.185, 0.135, 0.13, 8), a.botasVuelta, { y: -0.19 })); // vuelta ancha acampanada
    else rod.add(M(G.cil(0.16, 0.128, 0.1, 8), a.botasVuelta, { y: -0.175 })); // vuelta acampanada
    rod.add(M(jit(G.caja(0.17, 0.1, 0.27), 0.01, 6), a.botas, { y: -0.415, z: 0.05 })); // empeine y talón
    rod.add(M(jit(G.caja(0.155, 0.08, 0.11), 0.008, 7), a.botasPuntera, { y: -0.425, z: 0.2 })); // puntera
    rod.add(M(G.caja(0.18, 0.025, 0.36), a.botasPuntera, { y: -0.46, z: 0.075, borde: 0.01 })); // suela
    R[lado < 0 ? "piernaI" : "piernaD"] = p; R[lado < 0 ? "rodillaI" : "rodillaD"] = rod;
  }
  // Torso
  const torso = grp(0, 0.02, 0); caderas.add(torso); R.torso = torso; if (H) torso.scale.set(1.08, 1.1, 1.03);
  if (a.tunica) {
    torso.add(M(jit(G.cil(0.27, 0.36, 0.95, 8), 0.02, 11), a.tunica, { y: -0.12 }));
  }
  // Prisma octogonal con una cara plana al frente (torso en V: hombros anchos, cintura marcada)
  const g8 = (rt, rb, h) => { const g = G.cil(rt, rb, h, 8); g.rotateY(Math.PI / 8); return g; };
  const fz = (y) => 0.125 + 0.052 * (y - 0.11) / 0.44; // z de la cara frontal del chaleco a la altura y
  torso.add(M(jit(g8(0.265, 0.18, 0.52), 0.01, 2), a.camisa, { y: 0.31, s: [1, 1, 0.66] }));
  // Faldón claro de la camisa bajo el cinturón, con abertura delantera
  torso.add(M(jit(g8(0.2, 0.3, 0.17), 0.006, 22), a.heroe ? 0x7c7468 : a.camisa, { y: -0.065, s: [1, 1, 0.78] }));
  if (!a.tunica) { const ab = G.cono(0.05, 0.1, 3); ab.rotateY(Math.PI); torso.add(M(ab, a.pantalon, { y: -0.105, z: 0.19, borde: 0 })); }
  // Faja azul-gris, cinturón y hebilla grande
  torso.add(M(g8(0.2, 0.2, 0.09), a.faja, { y: 0.075, s: [1, 1, 0.72] }));
  torso.add(M(g8(0.212, 0.212, 0.07), a.cinturon, { y: 0.0, s: [1, 1, 0.75] }));
  torso.add(M(G.caja(0.13, 0.11, 0.03), a.hebilla, { y: 0.005, z: 0.155, borde: 0.015, o: { metalness: 0.6, roughness: 0.4 } }));
  torso.add(M(G.caja(0.07, 0.052, 0.034), a.cinturon, { x: 0.008, y: 0.005, z: 0.155, borde: 0 }));
  // Chaleco de cuero entallado, abierto por delante sobre un panel interior con cordón
  torso.add(M(jit(g8(0.29, 0.205, 0.44), 0.012, 7), a.chaleco, { y: 0.33, s: [1, 1, 0.66] }));
  torso.add(M(G.caja(0.1, 0.42, 0.016), a.chalecoInt, { y: 0.33, z: fz(0.33) + 0.002, rx: 0.118, borde: 0.008 }));
  for (let i = 0; i < 3; i++) { const y = 0.36 - i * 0.09; torso.add(M(G.esf(0.016, 5, 4), 0xc9ccd0, { x: -0.068, y, z: fz(y) + 0.006, borde: 0 })); }
  for (let i = 0; i < 4; i++) { const y = 0.34 - (i >> 1) * 0.06; torso.add(M(G.caja(0.07, 0.012, 0.01), 0x3e2a1e, { y, z: fz(y) + 0.013, rz: i % 2 ? -0.6 : 0.6, borde: 0 })); }
  // Cuello de camisa abierto: escote en V con piel y dos solapas grandes hacia fuera
  torso.add(M(G.cono(0.08, 0.2, 3), a.piel, { y: 0.48, z: 0.172, rx: Math.PI, borde: 0, o: { emissive: a.piel, emissiveIntensity: 0.18 } }));
  for (const lado of [-1, 1]) torso.add(M(G.cono(0.07, 0.15, 3), a.camisa, { x: 0.1 * lado, y: 0.535, z: 0.185, rx: Math.PI, rz: -0.45 * lado, borde: 0.014 }));
  // Brújula dorada al cinto (izquierda)
  torso.add(M(G.caja(0.014, 0.11, 0.014), a.brujula, { x: -0.125, y: -0.02, z: 0.152, rx: -0.45, borde: 0 }));
  const br = grp(-0.125, -0.1, 0.188); br.scale.setScalar(1.35); torso.add(br); R.brujula = br;
  br.add(M(G.cil(0.065, 0.065, 0.03, 10), a.brujula, { rx: Math.PI / 2, borde: 0.015, o: { metalness: 0.5, roughness: 0.4 } }));
  br.add(M(G.cil(0.05, 0.05, 0.01, 10), 0xf4ecd8, { rx: Math.PI / 2, z: 0.018, borde: 0 }));
  br.add(M(G.cono(0.015, 0.06, 3), 0xc0392b, { z: 0.026, y: 0.015, borde: 0, o: { emissive: 0xff6040, emissiveIntensity: 0.5 } }));
  // Mochila con saco enrollado
  if (a.mochila_grande) {
    const mo = grp(0, 0.32, -0.27); torso.add(mo); R.mochila = mo;
    mo.add(M(jit(G.caja(0.5, 0.56, 0.28), 0.02, 4), a.mochila, { y: -0.02 }));
    mo.add(M(G.caja(0.3, 0.5, 0.1), a.mochilaOsc, { y: -0.02, z: 0.13, borde: 0 })); // espaldera pegada al chaleco
    mo.add(M(G.caja(0.52, 0.2, 0.3), a.mochilaOsc, { y: 0.17 })); // tapa
    mo.add(M(G.caja(0.32, 0.22, 0.08), a.mochilaOsc, { y: -0.12, z: -0.17 })); // bolsillo trasero
    for (const lado of [-1, 1]) { // bolsillos laterales con solapa y broche
      mo.add(M(jit(G.caja(0.14, 0.26, 0.18), 0.012, 30 + lado), a.mochila, { x: 0.32 * lado, y: -0.13, z: -0.03 }));
      mo.add(M(G.caja(0.15, 0.08, 0.19), a.mochilaOsc, { x: 0.322 * lado, y: -0.02, z: -0.03, borde: 0.012 }));
      mo.add(M(G.esf(0.018, 5, 4), 0xc9ccd0, { x: 0.4 * lado, y: -0.05, z: -0.03, borde: 0 }));
    }
    // Saco de dormir enrollado: cilindro hexagonal claro, girado para que la tapa asome sobre el hombro
    const hex = (r, l) => { const g = G.cil(r, r, l, 6); g.rotateZ(Math.PI / 2); return g; };
    const rollo = grp(a.heroe ? -0.2 : -0.04, a.heroe ? 0.4 : 0.36, a.heroe ? -0.1 : -0.11); rollo.rotation.y = a.heroe ? 1.35 : 0.5; if (a.heroe) rollo.rotation.z = 0.35; mo.add(rollo);
    rollo.add(M(hex(0.18, 0.72), a.saco, {}));
    if (a.heroe) for (const lado of [-1, 1]) { // tapa con espiral: anillos alternos oscuros/claros, descentrados y girados
      [[0.155, 0x8f6a34], [0.128, a.saco], [0.1, 0x8f6a34], [0.074, a.saco], [0.048, 0x8f6a34], [0.022, a.saco]].forEach(([r, c], i) => {
        const g = hex(r, 0.02); g.rotateX(i * 0.26);
        rollo.add(M(g, c, { x: (0.362 + i * 0.005) * lado, y: (i % 2 ? 0.008 : -0.006), z: (i % 2 ? -0.006 : 0.008), borde: 0 }));
      });
      rollo.add(M(hex(0.192, 0.05), a.mochilaOsc, { x: 0.17 * lado, borde: 0.008 }));
    }
    else for (const lado of [-1, 1]) {
      rollo.add(M(hex(0.145, 0.02), 0xc9a560, { x: 0.362 * lado, borde: 0 }));
      rollo.add(M(hex(0.105, 0.02), a.saco, { x: 0.368 * lado, borde: 0 }));
      rollo.add(M(hex(0.06, 0.02), 0xa8843e, { x: 0.374 * lado, borde: 0 }));
      rollo.add(M(hex(0.192, 0.05), a.mochilaOsc, { x: 0.17 * lado, borde: 0.008 }));
    }
    // Tirantes delanteros
    for (const lado of [-1, 1]) torso.add(M(G.caja(0.04, 0.4, 0.02), a.cinturon, { x: 0.108 * lado, y: 0.36, z: fz(0.36) + 0.008, rx: 0.118, rz: -0.08 * lado, borde: 0.01 }));
  }
  // Cabeza
  const cuello = grp(0, 0.63, 0); torso.add(cuello); R.cuello = cuello;
  cuello.add(M(G.cil(0.075, 0.085, 0.17), a.piel, { y: -0.03, borde: 0.015 }));
  const cab = grp(0, H ? 0.055 : 0.03, 0.02); cuello.add(cab); R.cabeza = cab; if (H) { cab.scale.setScalar(0.86); cab.position.y = 0.07; cuello.position.y = 0.64; }
  // Cráneo abierto por abajo + mandíbula en cuña que acaba en barbilla fina (cara en V, no cuadrada)
  const pielO = { emissive: a.piel, emissiveIntensity: 0.18 };
  const craneo = jit(G.esf(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), 0.01, 9);
  cab.add(M(craneo, a.piel, { y: 0.175, s: [0.95, 1, 1], o: pielO }));
  if (H) { // mandíbula fina: tronco octogonal con cara plana al frente que estrecha hasta una barbilla suave
    const gj = G.cil(0.195, 0.09, 0.18, 8); gj.rotateY(Math.PI / 8);
    cab.add(M(jit(gj, 0.004, 10), a.piel, { y: 0.03, s: [0.93, 1, 0.92], o: pielO, borde: 0.014 }));
  }
  else cab.add(M(G.cil(0.18, 0.07, 0.16, 8), a.piel, { y: 0.03, s: [0.95, 1, 0.95], o: pielO, borde: 0.014 }));
  cab.add(M(G.cono(0.03, 0.07, 4), a.pielSombra, { y: 0.13, z: 0.2, rx: Math.PI / 2, borde: 0 })); // nariz
  for (const lado of [-1, 1]) {
    const oj = 1;
    cab.add(M(G.esf(0.045, 6, 4), a.piel, { x: 0.19 * lado, y: 0.15, s: [0.5, 1, 0.8], borde: 0.012 })); // orejas
    cab.add(M(G.esf(0.031 * oj, 8, 6), 0xffffff, { x: 0.072 * lado, y: 0.175, z: 0.172, s: H ? [1.18, 0.6, 0.5] : [1.05, 0.72, 0.5], borde: 0.008 }));
    cab.add(M(G.esf(0.02 * oj, 8, 6), a.ojos, { x: 0.072 * lado, y: 0.174, z: 0.187, s: [1, 0.95, 0.5], borde: 0 }));
    cab.add(M(G.esf(0.01 * oj, 6, 4), 0x10141c, { x: 0.072 * lado, y: 0.174, z: 0.197 + (oj - 1) * 0.02, borde: 0 }));
    cab.add(M(G.esf(0.006, 4, 3), 0xffffff, { x: 0.072 * lado + 0.008, y: 0.182 + (oj - 1) * 0.01, z: 0.2 + (oj - 1) * 0.025, borde: 0, o: { emissive: 0xffffff, emissiveIntensity: 0.6 } }));
    cab.add(M(G.caja((H ? 0.078 : 0.07) * oj, H ? 0.014 : 0.011, 0.02), PAL.tinta, { x: 0.073 * lado, y: (H ? 0.195 : 0.199) + (oj - 1) * 0.03, z: 0.183, rz: (H ? 0.16 : 0.1) * lado, borde: 0 })); // párpado
    // Cejas gruesas inclinadas hacia el centro; la izquierda algo más alta (gesto pícaro)
    if (H) cab.add(M(G.caja(0.1, 0.028, 0.03), 0x55291a, { x: 0.078 * lado, y: lado > 0 ? 0.243 : 0.229, z: 0.177, rz: (lado > 0 ? 0.36 : 0.24) * lado, borde: 0.006 })); // cejas oscuras marcadas, la izquierda arqueada
    else cab.add(M(G.caja(0.1, 0.028, 0.03), a.pelo, { x: 0.076 * lado, y: lado > 0 ? 0.25 : 0.238, z: 0.176, rz: (lado > 0 ? 0.3 : 0.2) * lado, borde: 0.008 }));
  }
  if (H) { // media sonrisa pícara: línea inclinada con la comisura izquierda bien subida y hoyuelo
    cab.add(M(G.caja(0.072, 0.013, 0.02), 0x7a3a2c, { x: -0.002, y: 0.056, z: 0.141, rz: 0.13, borde: 0 }));
    cab.add(M(G.caja(0.034, 0.012, 0.02), 0x7a3a2c, { x: 0.044, y: 0.071, z: 0.144, rz: 0.8, borde: 0 }));
    cab.add(M(G.caja(0.03, 0.008, 0.02), a.pielSombra, { x: 0.0, y: 0.034, z: 0.127, rz: 0.1, borde: 0 }));
  }
  else {
  // Sonrisa ladeada: línea inclinada con la comisura izquierda subida
  cab.add(M(G.caja(0.085, 0.016, 0.02), 0x8a4a3a, { x: 0.006, y: 0.078, z: 0.146, rz: 0.14, borde: 0 }));
  cab.add(M(G.caja(0.036, 0.014, 0.02), 0x8a4a3a, { x: 0.056, y: 0.094, z: 0.136, rz: 0.75, borde: 0 }));
  }
  if (a.barba) {
    cab.add(M(jit(G.cono(0.21, 0.4, 7), 0.03, 3), a.barba, { y: 0.0, z: 0.09, rx: Math.PI + 0.15, s: [1.05, 1, 0.7] }));
  }
  if (H && a.pelo_estilo === "puntas") {
    // Tupé alto del héroe: casquete echado atrás + mechones piramidales afilados en abanico (delante altos, detrás hacia la nuca)
    cab.add(M(jit(G.esf(0.21, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.015, 12), a.pelo, { y: 0.185, z: -0.02, rx: -0.42, s: [1, 0.95, 1.05] }));
    cab.add(M(jit(G.dod(0.15), 0.015, 13), a.pelo, { y: 0.32, z: -0.03, s: [1.15, 0.6, 1.15] }));
    const pico = (r, h, seed) => { const g = G.cono(r, h, 4); g.translate(0, h / 2, 0); return jit(g, 0.008, seed); };
    // [x, y, z (base), rx (+ adelante / - atrás), rz (ladeo), alto, radio]
    const picos = [[-.115, .27, .1, .1, .6, .19, .07], [-.045, .3, .115, .2, .22, .26, .08], [.04, .31, .115, .15, -.12, .33, .085], [.12, .28, .1, .1, -.55, .23, .075],
      [-.14, .27, 0, -.2, .8, .19, .075], [-.06, .33, .02, -.25, .25, .28, .09], [.05, .34, 0, -.3, -.2, .31, .09], [.145, .27, 0, -.2, -.8, .2, .075],
      [0, .32, -.09, -.65, 0, .28, .09], [-.09, .29, -.11, -.85, .35, .24, .09], [.09, .29, -.11, -.85, -.35, .24, .09],
      [0, .2, -.17, -1.4, 0, .2, .09], [-.1, .18, -.15, -1.45, .45, .18, .08], [.1, .18, -.15, -1.45, -.45, .18, .08]];
    picos.forEach(([x, y, z, rx, rz, h, r], i) => cab.add(M(pico(r * 1.25, h * 0.85, 80 + i), i % 3 === 1 ? a.peloClaro : a.pelo, { x, y, z, rx, rz, borde: 0.012 })));
    for (const lado of [-1, 1]) cab.add(M(G.caja(0.025, 0.11, 0.07), a.pelo, { x: 0.178 * lado, y: 0.21, z: 0.07, borde: 0.008 })); // patillas
  } else if (a.pelo_estilo === "puntas") {
    // Tupé castaño: casquete inclinado (deja frente libre), masa de volumen y mechones gruesos y romos hacia arriba y atrás
    cab.add(M(jit(G.esf(0.21, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.02, 12), a.pelo, { y: 0.185, z: -0.02, rx: -0.4, s: [1, 0.95, 1.05] }));
    cab.add(M(jit(G.dod(0.17), 0.02, 13), a.pelo, { y: 0.35, z: -0.02, s: [1.1, 0.72, 1.15] }));
    // [x, y, z (centro), rx (negativo = hacia atrás), rz (ladeo), tamaño]
    const ms = H ? 0.8 : 1;
    const mechones = [[.02, .43, .09, -.3, -.15, 1], [-.1, .4, .07, -.35, .35, .85], [.12, .41, .06, -.35, -.45, .9],
      [0, .47, -.04, -.7, 0, 1], [-.11, .42, -.06, -.8, .4, .85], [.11, .43, -.07, -.8, -.4, .85],
      [0, .4, -.16, -1.2, 0, .9], [-.1, .33, -.19, -1.5, .3, .75], [.1, .33, -.19, -1.5, -.3, .75],
      [-.19, .3, -.03, -.5, 1, .6], [.19, .3, -.03, -.5, -1, .6], [0, .2, -.2, -1.9, 0, .6],
      [-.11, .24, -.18, -1.75, .35, .6], [.11, .24, -.18, -1.75, -.35, .6]];
    mechones.forEach(([x, y, z, rx, rz, s], i) => {
      cab.add(M(jit(G.cil(0.03 * s, 0.1 * s, 0.22 * s * ms, 5), 0.01, 60 + i), i % 3 === 0 ? a.peloClaro : a.pelo, { x, y: H ? y - 0.03 : y, z, rx, rz: H ? rz - 0.4 : rz, borde: 0.014 }));
    });
    // Flequillo ladeado: mechones planos que caen sobre la frente hacia un lado
    for (const [x, y, z, rz] of [[-.03, .32, .185, 2.5], [.06, .315, .178, 2.2], [.13, .3, .135, -2.6]])
      cab.add(M(G.cono(0.055, 0.15, 4), a.pelo, { x, y, z, rx: -0.25, rz, s: [1, 1, 0.55], borde: 0.012 }));
  } else if (a.pelo_estilo === "largo") {
    cab.add(M(jit(G.esf(0.215, 8, 6), 0.015, 14), a.pelo, { y: 0.2, z: -0.03, s: [1, 1, 1.05] }));
    cab.add(M(jit(G.caja(0.36, 0.42, 0.14), 0.02, 15), a.pelo, { y: 0.02, z: -0.12 }));
  } else if (a.pelo_estilo === "corto") {
    cab.add(M(jit(G.esf(0.21, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.02, 16), a.pelo, { y: 0.19, z: -0.02 }));
  }
  if (a.capucha) {
    cab.add(M(jit(G.esf(0.25, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 0.02, 17), a.capucha, { y: 0.15, z: -0.08, rx: -0.7 }));
    torso.add(M(jit(G.cil(0.24, 0.42, 0.9, 8, 1, true), 0.02, 18), a.capucha, { y: 0.08, z: -0.07, s: [1, 1, 0.8], o: { side: THREE.DoubleSide } }));
  }
  if (a.turbante) { cab.add(M(jit(G.esf(0.225, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), 0.02, 19), a.turbante, { y: 0.24, z: -0.02, s: [1, 1.2, 1] }));
    for (let i = 0; i < 3; i++) cab.add(M(G.toro ? G.toro() : new THREE.TorusGeometry(0.2 - i * 0.03, 0.03, 4, 10), i % 2 ? 0xd8c8a4 : a.turbante, { y: 0.27 + i * 0.07, z: -0.02, rx: Math.PI / 2 + 0.15, borde: 0.01 })); }
  if (a.casco) {
    cab.add(M(G.esf(0.225, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), a.casco, { y: 0.2 }));
    cab.add(M(G.cil(0.04, 0.04, 0.03, 8), 0xffe27a, { y: 0.32, z: 0.2, rx: Math.PI / 2, borde: 0.01, o: { emissive: 0xffd040, emissiveIntensity: 1 } }));
  }
  // Brazos (pivote en el hombro, tapado por el chaleco)
  for (const lado of [-1, 1]) {
    const b = grp((H ? 0.33 : 0.3) * lado, 0.5, 0); torso.add(b);
    b.add(M(G.esf(0.092, 6, 5), a.camisa, { y: -0.02 }));
    b.add(M(jit(G.cil(0.088, 0.08, 0.28), 0.008, 20 + lado), a.camisa, { y: -0.14 }));
    b.add(M(G.cil(0.097, 0.097, 0.075, 7), a.camisa, { y: -0.265 })); // manga arremangada sobre el codo
    const codo = grp(0, -0.3, 0); b.add(codo);
    codo.add(M(G.cil(0.064, 0.055, 0.24), a.piel, { y: -0.08 })); // antebrazo desnudo
    codo.add(M(G.cil(0.072, 0.066, 0.09, 7), a.guantes, { y: -0.185 }));
    const mano = grp(0, -0.25, 0.01); codo.add(mano);
    mano.add(M(jit(G.caja(0.105, 0.12, 0.1), 0.01, 21), a.guantes, {}));
    mano.add(M(G.caja(0.085, 0.04, 0.08), a.piel, { y: -0.07, borde: 0.012 }));
    R[lado < 0 ? "brazoI" : "brazoD"] = b; R[lado < 0 ? "codoI" : "codoD"] = codo; R[lado < 0 ? "manoI" : "manoD"] = mano;
  }
  cab.traverse(o => { if (o.isMesh) o.castShadow = false; });
  raiz.scale.setScalar(a.escala);
  raiz.userData = { rig: R, caderas, cuerpo, aspecto: a, hc, altura: (H ? 1.95 : 1.85) * a.escala };
  return raiz;
}

export function crearHeroe() { return crearHumano({ ...ASPECTO_HEROE, heroe: true }); }

// Arma en la mano derecha
export function crearArma(tipo = "cuchillo") {
  const g = grp();
  const hoja = tipo === "runica" ? 0x8fe8ff : tipo === "cristal" ? 0xd8d0f4 : 0xc9ccd0;
  const largo = tipo === "cuchillo" ? 0.32 : 0.75;
  g.add(M(G.cil(0.025, 0.025, 0.16, 6), 0x4c3a35, { y: 0, borde: 0.01 }));
  g.add(M(G.caja(0.18, 0.035, 0.05), 0xb08a3a, { y: 0.09, borde: 0.01 }));
  g.add(M(G.caja(0.06, largo, 0.018), hoja, { y: 0.1 + largo / 2, borde: 0.012, o: tipo !== "cuchillo" ? { emissive: hoja, emissiveIntensity: 0.35 } : {} }));
  g.add(M(G.cono(0.03, 0.08, 4), hoja, { y: 0.14 + largo, borde: 0.01 }));
  return g;
}

// Animación del rig humanoide. estado: reposo | andar | correr | saltar | caer | golpe | rodar
export function animarHumano(h, estado, t, extra = {}) {
  const R = h.userData.rig, c = h.userData.caderas, hc = h.userData.hc ?? 0.84;
  const s = Math.sin, k = estado === "correr" ? 11 : 7.5;
  const res = (o) => { o.rotation.set(0, 0, 0); };
  ["piernaI", "piernaD", "rodillaI", "rodillaD", "brazoI", "brazoD", "codoI", "codoD", "torso", "cuello", "cabeza"].forEach(n => R[n] && res(R[n]));
  c.position.y = hc; h.userData.cuerpo.rotation.set(0, 0, 0); h.userData.cuerpo.position.y = 0;
  R.brazoI.rotation.z = -0.12; R.brazoD.rotation.z = 0.12;
  if (estado === "reposo") {
    const r = s(t * 2);
    c.position.y = hc + r * 0.008; R.torso.rotation.x = r * 0.015; R.cabeza.rotation.y = s(t * 0.6) * 0.15;
    R.brazoI.rotation.z = -0.22 - r * 0.02; R.brazoD.rotation.z = 0.26 + r * 0.02; R.codoD.rotation.x = -0.3; R.codoI.rotation.x = -0.18;
    // Contrapposto: peso en la pierna izquierda, la derecha adelantada y abierta, hombros y cabeza compensando
    R.piernaI.rotation.z = -0.05; R.piernaD.rotation.z = 0.15; R.piernaD.rotation.y = 0.3; R.piernaD.rotation.x = -0.1; R.rodillaD.rotation.x = 0.18;
    R.torso.rotation.y = -0.1; R.torso.rotation.z = 0.045; R.cabeza.rotation.z = -0.07;
    if (h.userData.aspecto?.heroe) { // pose de la hoja: piernas abiertas, brazos separados con los codos algo doblados
      R.piernaI.rotation.z = -0.13; R.piernaD.rotation.z = 0.2;
      R.brazoI.rotation.z = -0.34 - r * 0.02; R.brazoD.rotation.z = 0.36 + r * 0.02; R.codoD.rotation.x = -0.45; R.codoI.rotation.x = -0.35;
    }
  } else if (estado === "andar" || estado === "correr") {
    const a = estado === "correr" ? 0.85 : 0.55, f = t * k;
    R.piernaI.rotation.x = s(f) * a; R.piernaD.rotation.x = -s(f) * a;
    R.rodillaI.rotation.x = Math.max(0, -Math.cos(f)) * a * 1.4; R.rodillaD.rotation.x = Math.max(0, Math.cos(f)) * a * 1.4;
    R.brazoI.rotation.x = -s(f) * a * 0.9; R.brazoD.rotation.x = s(f) * a * 0.9;
    R.codoI.rotation.x = -0.4 - (estado === "correr" ? 0.7 : 0); R.codoD.rotation.x = -0.4 - (estado === "correr" ? 0.7 : 0);
    c.position.y = hc + Math.abs(Math.cos(f)) * 0.05 - 0.02;
    R.torso.rotation.x = estado === "correr" ? 0.22 : 0.06; R.torso.rotation.y = s(f) * 0.1;
  } else if (estado === "saltar" || estado === "caer") {
    const sube = estado === "saltar";
    R.piernaI.rotation.x = sube ? -0.9 : -0.3; R.rodillaI.rotation.x = sube ? 1.3 : 0.5;
    R.piernaD.rotation.x = sube ? 0.4 : 0.2; R.rodillaD.rotation.x = sube ? 0.5 : 0.3;
    R.brazoI.rotation.x = sube ? 0.6 : -0.8; R.brazoD.rotation.x = sube ? -0.9 : -0.8;
    R.brazoI.rotation.z = -0.5; R.brazoD.rotation.z = 0.5; R.torso.rotation.x = sube ? 0.1 : -0.05;
  } else if (estado === "golpe") {
    const p = extra.progreso ?? (t % 0.45) / 0.45; // 0..1
    const giro = p < 0.35 ? -p / 0.35 : -1 + (p - 0.35) / 0.65 * 2.2;
    R.torso.rotation.y = giro * 0.5; R.brazoD.rotation.x = -1.4 - (p < .35 ? p : 0.35) * 2 + (p > .35 ? (p - .35) * 3.4 : 0);
    R.brazoD.rotation.z = 0.3 + giro * 0.5; R.codoD.rotation.x = -0.3;
    R.brazoI.rotation.x = -0.5; R.piernaI.rotation.x = -0.4; R.piernaD.rotation.x = 0.3; R.rodillaD.rotation.x = 0.3;
    c.position.y = hc - 0.04;
  } else if (estado === "rodar") {
    const p = extra.progreso ?? 0;
    h.userData.cuerpo.rotation.x = p * Math.PI * 2; h.userData.cuerpo.position.y = 0.45 - Math.cos(p * Math.PI * 2) * 0.45 + 0.05;
    R.piernaI.rotation.x = R.piernaD.rotation.x = -1.4; R.rodillaI.rotation.x = R.rodillaD.rotation.x = 1.8;
    R.brazoI.rotation.x = R.brazoD.rotation.x = -1.2; R.torso.rotation.x = 0.5;
  }
}

// ---------------------------------------------------------------- VIAJEROS
export const VIAJEROS = {
  lyra: { nombre: "Lyra", oficio: "arquera", aspecto: { piel: 0xf0c4a0, pelo: 0x7a4626, peloClaro: 0x7a4626, pelo_estilo: "largo", capucha: 0x6b6a3c, camisa: 0x8a8a5a, chaleco: 0x8a5a34, chalecoOsc: 0x6a4426, pantalon: 0x6a645a, botas: 0x5e4a3a, botasVuelta: 0x6e5848, mochila_grande: false, ojos: 0x4a7a40 } },
  bruno: { nombre: "Bruno", oficio: "minero", aspecto: { piel: 0xe8b08a, pelo: 0x5a3420, peloClaro: 0x5a3420, pelo_estilo: "corto", barba: 0x8a4a26, casco: 0x8a8478, camisa: 0x9a7a54, chaleco: 0xa0703e, chalecoOsc: 0x7a5430, pantalon: 0x8a6a48, botas: 0x4a3a30, mochila_grande: false, escala: 0.85, ojos: 0x4a3020 } },
  iko: { nombre: "Iko", oficio: "mago", aspecto: { piel: 0xf0c4a0, pelo: 0x5a3a22, peloClaro: 0x6a4a2a, pelo_estilo: "corto", camisa: 0xd8c8a4, chaleco: 0x4a7ab0, chalecoOsc: 0x3a6090, tunica: 0xd0bc90, pantalon: 0x4a6a9a, botas: 0x6a4a30, mochila_grande: false, escala: 0.9, ojos: 0x4a3a2a } },
  samir: { nombre: "Samir", oficio: "mercader", aspecto: { piel: 0xc88e64, pelo: 0xc8c0b0, peloClaro: 0xc8c0b0, pelo_estilo: "corto", barba: null, turbante: 0xeadcbc, camisa: 0xf0e4c8, chaleco: 0xe0cca4, chalecoOsc: 0xd0b890, tunica: 0xeee2c6, pantalon: 0xd8caa8, botas: 0x7a5a3a, mochila_grande: false, ojos: 0x3a2a1a } },
};
export function crearViajero(id) {
  const v = VIAJEROS[id], h = crearHumano(v.aspecto), R = h.userData.rig;
  if (id === "lyra") { // arco a la espalda y carcaj
    const arco = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 10, Math.PI * 0.9), mat(0x7a4a2a));
    arco.scale.setScalar(1.3); arco.position.set(0.05, 0.3, -0.22); arco.rotation.z = Math.PI / 2 + 0.2; R.torso.add(arco);
    R.torso.add(M(G.cil(0.07, 0.07, 0.5), 0x5a3a26, { x: -0.1, y: 0.4, z: -0.2, rz: 0.4 }));
  } else if (id === "bruno") {
    const pico = grp(); pico.add(M(G.cil(0.03, 0.03, 0.9, 5), 0x6a4a2a, { y: 0.3 })); pico.add(M(G.cono(0.04, 0.6, 4), 0x9a9a9e, { y: 0.72, rz: Math.PI / 2 }));
    R.manoD.add(pico); pico.rotation.x = 1.4;
    R.torso.add(M(G.caja(0.4, 0.9, 0.04), 0xb08050, { y: 0.0, z: 0.18 }));
    h.scale.set(0.98, 0.85, 0.98);
  } else if (id === "iko") {
    R.torso.add(M(G.caja(0.16, 0.85, 0.03), 0x4a7ab0, { y: -0.15, z: 0.2, borde: 0.01 }));
    const b = grp(); b.add(M(G.cil(0.025, 0.03, 1.6, 5), 0x6a4a2a, { y: 0.3 }));
    b.add(M(G.ico(0.09), 0x5ff0c8, { y: 1.15, s: [0.8, 1.5, 0.8], o: { emissive: 0x19bd9b, emissiveIntensity: 1.2 } }));
    R.manoD.add(b);
  } else if (id === "samir") {
    R.torso.add(M(G.cil(0.25, 0.25, 0.1, 8), 0xe07a30, { y: 0.03, s: [1, 1, 0.8] }));
    R.cabeza.add(M(jit(G.cono(0.13, 0.16, 6), 0.01, 51), 0xe4e0d8, { y: 0.02, z: 0.1, rx: Math.PI + 0.3, s: [1, 1, 0.6] }));
    R.cabeza.add(M(G.caja(0.08, 0.012, 0.02), 0x8a4a3a, { y: 0.09, z: 0.15, borde: 0 }));
    R.torso.add(M(G.caja(0.06, 0.6, 0.03), 0x7a5a3a, { y: 0.25, z: 0.17, rz: 0.6, borde: 0.01 }));
    for (const [x, z, c] of [[-0.3, 0.05, 0x8a5a3a], [-0.28, -0.1, 0xd8b040], [0.3, 0.05, 0xc85a7a], [0.3, -0.12, 0x8a8a8a]]) R.torso.add(M(jit(G.esf(0.13, 6, 5), 0.02, 50), c, { x, y: -0.2, z }));
  }
  h.userData.viajero = id; return h;
}

// ---------------------------------------------------------------- ENEMIGOS
// Cada constructor devuelve un grupo con userData.anim(t, estado)
export const ENEMIGOS = {
  fatuo: { nombre: "Fatuo errante", vida: 26, dano: 6, vel: 3.2, rango: 5, xp: 10, bioma: "pantano", gota: ["esencia"], distancia: true, vuela: true, nocturno: true },
  acechador: { nombre: "Acechador de raíces", vida: 55, dano: 12, vel: 4.6, rango: 2.2, xp: 14, bioma: "bosque", gota: ["madera", "fibra", "esencia"], acecha: true },
  escarabajo: { nombre: "Escarabajo de cristal", vida: 80, dano: 13, vel: 2.4, rango: 2.0, xp: 16, bioma: "desierto", gota: ["cristal", "esencia"] },
  sombra: { nombre: "Sombra del pantano", vida: 40, dano: 10, vel: 3.0, rango: 2.0, xp: 14, bioma: "pantano", gota: ["esencia", "fibra"] },
  cangrejo: { nombre: "Cangrejo de ruina", vida: 70, dano: 10, vel: 2.4, rango: 1.9, xp: 16, bioma: "mar", gota: ["piedra", "esencia"] },
};
// Un guardián de ruina por bioma (mismo modelo, «guardian»)
export const JEFES = {
  bosque: { id: "guardian", nombre: "Guardián del Claro", vida: 380, dano: 20, vel: 2.2, rango: 3.4, xp: 120 },
  desierto: { id: "guardian", nombre: "Guardián de la Duna", vida: 420, dano: 22, vel: 2.0, rango: 3.4, xp: 130 },
  pantano: { id: "guardian", nombre: "Guardián de la Ciénaga", vida: 400, dano: 21, vel: 1.9, rango: 3.4, xp: 130 },
  mar: { id: "guardian", nombre: "Guardián de la Marea", vida: 440, dano: 23, vel: 2.0, rango: 3.4, xp: 140 },
};
// Provisional mientras se hacen los modelos nuevos: constructores antiguos reutilizados
// Constructores por código: acechador reutiliza la criatura de raíces; guardián y fatuo, solo si su GLB no carga
const ALIAS = { guardian: "golem" };

const CORTEZA = 0x8a7154, CORTEZA_OSC = 0x6a5440, MUSGO = 0x8aaa44, MUSGO_OSC = 0x6a8a34;
const CRISTAL = 0xe2d4ff, CRISTAL_OSC = 0xbca4ee, PIEDRA_GRIS = 0xa4aaa4, PIEDRA_OSC = 0x868c88;

function patas(g, n, cfg) {
  const L = [];
  for (let i = 0; i < n; i++) for (const lado of [-1, 1]) {
    const p = grp(cfg.x0 * lado, cfg.y, cfg.z0 + i * cfg.dz); g.add(p);
    p.add(M(G.cil(cfg.r, cfg.r * 0.7, cfg.l, 5), cfg.c, { y: -cfg.l / 2, rz: cfg.abre * lado }));
    p.userData.fase = i * 1.7 + (lado > 0 ? Math.PI : 0); L.push(p);
  }
  return L;
}

export function crearEnemigo(tipo) {
  if (hayGLB(tipo) && ENEMIGO_GLB[tipo]) return ENEMIGO_GLB[tipo]();
  if (tipo === "escarabajo") return crearEscarabajo();
  if (tipo === "sombra") return crearSombra();
  if (tipo === "acechador") return crearAcechador();
  tipo = ALIAS[tipo] || tipo;
  const g = grp(); let anim = () => {};
  if (tipo === "brotelobo") {
    const CL = 0x9a866c, CV = 0x6e5e4c, VETA = 0xc0aa88, OSC = 0x48403a, HOJA = 0x5e8a2c;
    const c = grp(0, 0.62, 0); g.add(c);
    // torso: pecho alto delante, lomo, grupa y vientre oscuro
    c.add(M(jit(G.dod(0.3), 0.05, 1), CL, { z: 0.24, y: 0.02, s: [0.95, 1.1, 1.15] }));
    c.add(M(jit(G.cil(0.25, 0.2, 0.7, 6), 0.04, 2), CL, { z: -0.1, rx: Math.PI / 2 }));
    c.add(M(jit(G.dod(0.24), 0.04, 5), CV, { z: -0.44, y: 0.01, s: [1, 0.95, 1.1] }));
    c.add(M(jit(G.dod(0.2), 0.03, 9), OSC, { z: -0.05, y: -0.1, s: [0.85, 0.7, 2.2] }));
    // vetas claras de corteza en los flancos
    for (let i = 0; i < 6; i++) for (const l of [-1, 1]) c.add(M(G.caja(0.035, 0.24 - (i % 2) * 0.06, 0.04), i % 3 ? VETA : OSC, { x: l * (i < 2 ? 0.235 : 0.2), y: 0.02 - (i % 2) * 0.05, z: 0.36 - i * 0.15, rx: (i % 2 ? -0.5 : 0.4), borde: 0 }));
    // manto continuo de musgo en lomo, hombros y pecho, con hojas
    const mus = (p, x, y, z, s, sd, col = MUSGO, e = [1.3, 0.5, 1.15]) => p.add(M(jit(G.dod(s), 0.03, sd), col, { x, y, z, s: e, borde: 0.012 }));
    mus(c, 0, 0.3, 0.3, 0.17, 31); mus(c, 0.05, 0.25, 0.1, 0.16, 32, MUSGO_OSC); mus(c, -0.04, 0.21, -0.1, 0.16, 33); mus(c, 0.03, 0.2, -0.3, 0.15, 34, MUSGO_OSC); mus(c, 0, 0.2, -0.48, 0.13, 35);
    for (const l of [-1, 1]) { mus(c, 0.2 * l, 0.14, 0.26, 0.11, 36 + l, MUSGO_OSC, [0.6, 1.1, 1.2]); mus(c, 0.18 * l, 0.1, -0.1 - 0.1 * l, 0.1, 38 + l, MUSGO, [0.6, 1.0, 1.3]); }
    mus(c, 0, -0.06, 0.54, 0.13, 40, MUSGO, [1.2, 1.0, 0.5]);
    for (let i = 0; i < 6; i++) c.add(M(G.cono(0.05, 0.17, 4), HOJA, { x: (i % 2 ? 0.07 : -0.08), y: 0.36 - i * 0.025 + (i === 0 ? 0.03 : 0), z: 0.32 - i * 0.16, rx: -0.5, rz: (i % 2 ? -0.4 : 0.4), s: [1, 1, 0.35], borde: 0.01 }));
    // cuello grueso y melena del pecho
    c.add(M(jit(G.cil(0.15, 0.21, 0.36, 6), 0.03, 12), CL, { y: 0.2, z: 0.44, rx: 0.85 }));
    for (let k = -1; k <= 1; k++) c.add(M(G.cono(0.09, 0.26, 4), k ? CV : OSC, { x: k * 0.1, y: 0.02 + Math.abs(k) * 0.04, z: 0.5 - Math.abs(k) * 0.05, rx: Math.PI - 0.6, rz: k * 0.3 }));
    // cabeza de lobo: cráneo, hocico afilado, orejas triangulares grandes, ojo verde
    const cab = grp(0, 0.36, 0.64); c.add(cab);
    cab.add(M(jit(G.dod(0.18), 0.03, 3), CL, { s: [1.05, 0.95, 1.1] }));
    cab.add(M(jit(G.cil(0.05, 0.115, 0.36, 5), 0.015, 33), CL, { z: 0.28, y: -0.045, rx: Math.PI / 2 + 0.12 }));
    cab.add(M(G.caja(0.085, 0.035, 0.27), OSC, { z: 0.24, y: -0.125, rx: 0.12 }));
    cab.add(M(G.dod(0.04), 0x2a2220, { z: 0.46, y: -0.06, borde: 0 }));
    for (const l of [-1, 1]) { cab.add(M(G.cono(0.08, 0.28, 4), CV, { x: 0.105 * l, y: 0.24, z: -0.05, rz: -0.22 * l, s: [0.9, 1, 0.9] }));
      cab.add(M(G.cono(0.045, 0.19, 3), 0x3a2e2a, { x: 0.105 * l, y: 0.225, z: 0, rz: -0.22 * l, s: [0.9, 1, 0.6], borde: 0 }));
      cab.add(M(G.cono(0.075, 0.22, 4), CV, { x: 0.15 * l, y: -0.06, z: -0.02, rz: -2.0 * l, s: [1, 1, 0.6] }));
      cab.add(M(G.cono(0.012, 0.05, 3), 0xf0e8d8, { x: 0.035 * l, y: -0.12, z: 0.4, rx: Math.PI, borde: 0 }));
      cab.add(M(G.caja(0.075, 0.032, 0.03), 0xb8f050, { x: 0.09 * l, y: 0.04, z: 0.165, ry: 0.55 * l, rz: 0.3 * l, borde: 0, o: { emissive: 0x90e030, emissiveIntensity: 1.3 } }));
      cab.add(M(G.caja(0.09, 0.03, 0.05), OSC, { x: 0.09 * l, y: 0.076, z: 0.165, ry: 0.55 * l, rz: 0.35 * l, borde: 0 })); }
    // cola grande, esponjosa y caída
    const cola = grp(0, 0.08, -0.62); c.add(cola); const tr = -2.04;
    cola.add(M(jit(G.cil(0.13, 0.085, 0.32, 5), 0.02, 4), CV, { y: -0.054, z: -0.107, rx: tr }));
    cola.add(M(jit(G.dod(0.17), 0.03, 6), CV, { y: -0.18, z: -0.356, rx: tr, s: [1.15, 1.5, 1.15] }));
    cola.add(M(jit(G.cono(0.125, 0.36, 5), 0.02, 7), OSC, { y: -0.306, z: -0.605, rx: tr }));
    cola.add(M(G.cono(0.07, 0.2, 4), OSC, { y: -0.31, z: -0.346, rx: tr - 0.5 }));
    cola.add(M(G.cono(0.07, 0.2, 4), CL, { y: -0.2, z: -0.178, rx: tr - 0.5 }));
    mus(cola, 0, -0.06, -0.36, 0.1, 42, MUSGO_OSC, [1.2, 0.5, 1.4]);
    // patas gruesas en 2 segmentos con zarpas
    const P = []; for (const [pz, f] of [[0.28, 0], [-0.42, 1.7]]) for (const l of [-1, 1]) { const tras = pz < 0;
      const p = grp(0.15 * l, -0.05, pz); c.add(p); p.userData.fase = f + (l > 0 ? Math.PI : 0);
      p.add(M(jit(G.dod(0.15), 0.03, 70 + l), tras ? CV : CL, { s: [0.8, 1.25, tras ? 1.25 : 1.0] }));
      p.add(M(jit(G.cil(0.105, 0.075, 0.34, 5), 0.02, 8 + l), CL, { y: -0.14, rx: tras ? 0.3 : -0.1 }));
      const r = grp(0, -0.28, tras ? -0.08 : 0.02); p.add(r);
      r.add(M(G.dod(0.08), CV, {}));
      r.add(M(G.cil(0.07, 0.06, 0.3, 5), CV, { y: -0.12, rx: tras ? -0.35 : 0.05 }));
      r.add(M(jit(G.caja(0.14, 0.075, 0.19), 0.015, 72), OSC, { y: -0.253, z: 0.05 }));
      for (let k = -1; k <= 1; k++) { r.add(M(G.dod(0.035), CV, { x: k * 0.045, y: -0.26, z: 0.15, borde: 0.008 }));
        r.add(M(G.cono(0.016, 0.07, 3), 0xe8dcc0, { x: k * 0.045, y: -0.275, z: 0.19, rx: Math.PI / 2 + 0.3, borde: 0 })); }
      mus(p, 0.1 * l, -0.02, 0, 0.07, 80 + l, MUSGO, [0.6, 1, 1]); mus(r, 0.05 * l, -0.1, 0, 0.045, 84 + l, MUSGO_OSC, [0.7, 1.2, 1]); P.push(p); }
    anim = (t, e) => { const v = e === "mover" ? 1 : 0; P.forEach(p => p.rotation.x = Math.sin(t * 10 + p.userData.fase) * 0.6 * v);
      c.position.y = 0.62 + Math.abs(Math.sin(t * 10)) * 0.04 * v; cola.rotation.y = Math.sin(t * 4) * 0.4; cab.rotation.x = e === "atacar" ? 0.4 : 0; };
  } else if (tipo === "setarron") {
    const c = grp(); g.add(c);
    c.add(M(jit(G.cil(0.17, 0.23, 0.6, 7), 0.03, 5), 0xd8c09a, { y: 0.62 }));
    const som = jit(G.esf(0.5, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, 6);
    c.add(M(som, 0xd8443a, { y: 0.9, s: [1, 0.8, 1] }));
    c.add(M(G.cil(0.48, 0.36, 0.08, 9), 0xf0e0c0, { y: 0.88 }));
    for (const [th, ph] of [[0.3, 0.5], [2.1, 0.6], [4.0, 0.55], [1.2, 1.1], [3.2, 1.15], [5.2, 1.1], [0, 0]]) {
      const R0 = 0.5, x = Math.sin(ph) * Math.cos(th) * R0, z = Math.sin(ph) * Math.sin(th) * R0, y = 0.9 + Math.cos(ph) * R0 * 0.8;
      c.add(M(G.esf(0.075, 6, 3), 0xf4c84a, { x: x * 1.02, y: y + 0.01, z: z * 1.02, rx: -Math.sin(th) * ph, rz: Math.cos(th) * ph, s: [1, 0.35, 1], borde: 0 })); }
    for (const l of [-1, 1]) c.add(M(G.caja(0.045, 0.07, 0.02), 0x302021, { x: 0.065 * l, y: 0.74, z: 0.2, borde: 0 }));
    const P = []; for (const l of [-1, 1]) { const p = grp(0.12 * l, 0.36, 0); c.add(p); p.add(M(G.cil(0.07, 0.065, 0.36, 5), 0xb89a74, { y: -0.17 })); p.add(M(G.caja(0.13, 0.06, 0.2), 0x9a7a54, { y: -0.34, z: 0.04 })); P.push(p); }
    const B = []; for (const l of [-1, 1]) { const p = grp(0.24 * l, 0.75, 0); c.add(p); p.add(M(G.cil(0.045, 0.035, 0.3, 5), 0xb89a74, { y: -0.14, rz: 0.3 * l })); B.push(p); }
    anim = (t, e) => { const v = e === "mover" ? 1 : 0; P[0].rotation.x = Math.sin(t * 8) * 0.6 * v; P[1].rotation.x = -Math.sin(t * 8) * 0.6 * v;
      B[0].rotation.x = -Math.sin(t * 8) * 0.5 * v; B[1].rotation.x = Math.sin(t * 8) * 0.5 * v; c.scale.y = e === "atacar" ? 0.9 + Math.sin(t * 20) * 0.05 : 1; };
  } else if (tipo === "escorpion") {
    const c = grp(0, 0.4, 0); g.add(c);
    c.add(M(jit(G.dod(0.36), 0.06, 7), CRISTAL, { s: [1, 0.55, 1.3], o: { emissive: 0x6040a0, emissiveIntensity: 0.15 } }));
    c.add(M(jit(G.dod(0.22), 0.04, 8), CRISTAL_OSC, { z: 0.38, s: [1, 0.6, 1] }));
    const cola = grp(0, 0.1, -0.4); c.add(cola); let pr = cola;
    for (let i = 0; i < 5; i++) { const s = grp(0, 0, -0.08); pr.add(s); s.rotation.x = -0.55; s.add(M(G.ico(0.13 - i * 0.012), i % 2 ? CRISTAL : CRISTAL_OSC, { z: -0.1, s: [1, 1, 1.4] })); const n = grp(0, 0, -0.2); s.add(n); pr = n; }
    pr.add(M(G.cono(0.06, 0.24, 4), 0xf0e0ff, { rx: 1.2, o: { emissive: 0xc0a0ff, emissiveIntensity: 0.6 } }));
    const pinzas = []; for (const l of [-1, 1]) { const p = grp(0.25 * l, 0, 0.45); c.add(p); p.add(M(G.cil(0.05, 0.04, 0.35, 4), CRISTAL_OSC, { z: 0.15, rx: Math.PI / 2, rz: 0 }));
      p.add(M(jit(new THREE.OctahedronGeometry(0.14), 0.02, 9), CRISTAL, { z: 0.38, s: [1.1, 0.7, 1.2] }));
      p.add(M(G.cono(0.05, 0.26, 4), CRISTAL_OSC, { z: 0.56, x: 0.05, rx: Math.PI / 2, rz: 0.3 })); p.add(M(G.cono(0.05, 0.26, 4), CRISTAL, { z: 0.56, x: -0.05, rx: Math.PI / 2, rz: -0.3 })); pinzas.push(p); }
    const P = patas(c, 4, { x0: 0.26, y: -0.02, z0: -0.3, dz: 0.18, r: 0.045, l: 0.55, c: CRISTAL_OSC, abre: 1.0 });
    anim = (t, e) => { const v = e === "mover" ? 1 : 0; P.forEach(p => p.rotation.x = Math.sin(t * 14 + p.userData.fase) * 0.35 * v);
      cola.rotation.x = e === "atacar" ? -0.6 + Math.sin(t * 14) * 0.4 : Math.sin(t * 2) * 0.1; pinzas.forEach((p, i) => p.rotation.y = Math.sin(t * 3 + i) * 0.2); };
  } else if (tipo === "golem" || tipo === "coloso") {
    const esc = tipo === "coloso" ? 1.9 : 1; const c = grp(0, 0, 0); g.add(c); c.scale.setScalar(esc);
    const cuerpo = grp(0, 1.3, 0); c.add(cuerpo);
    cuerpo.add(M(jit(G.dod(0.55), 0.1, 10), CRISTAL, { s: [1.1, 1, 0.8], o: { emissive: 0x5030a0, emissiveIntensity: 0.2 } }));
    cuerpo.add(M(G.ico(0.14), 0xffffff, { z: 0.38, borde: 0, o: { emissive: 0xe0c0ff, emissiveIntensity: 1.5 } }));
    cuerpo.add(M(jit(G.dod(0.25), 0.05, 11), CRISTAL_OSC, { y: 0.62, z: 0.08 }));
    for (const l of [-1, 1]) cuerpo.add(M(G.caja(0.07, 0.03, 0.03), 0xffe0ff, { x: 0.08 * l, y: 0.64, z: 0.3, borde: 0, o: { emissive: 0xff80ff, emissiveIntensity: 2 } }));
    for (let i = 0; i < 9; i++) cuerpo.add(M(G.cil(0.0, 0.1 + (i % 2) * 0.04, 0.6 + (i % 3) * 0.2, 6), i % 2 ? CRISTAL : 0xf4eeff, { x: (i - 4) * 0.13, y: 0.6, z: -0.2, rz: (i - 4) * 0.22, rx: -0.3, o: { emissive: 0x9070d0, emissiveIntensity: 0.25 } }));
    for (const l of [-1, 1]) for (let i = 0; i < 3; i++) cuerpo.add(M(G.cil(0.0, 0.09, 0.5, 6), 0xf4eeff, { x: 0.62 * l, y: 0.45 + i * 0.08, z: (i - 1) * 0.15, rz: -l * (0.4 + i * 0.3) }));
    const B = []; for (const l of [-1, 1]) { const b = grp(0.68 * l, 0.25, 0); cuerpo.add(b); b.add(M(jit(G.dod(0.25), 0.05, 12 + l), CRISTAL_OSC, { y: -0.25 })); b.add(M(jit(G.dod(0.2), 0.04, 44 + l), CRISTAL_OSC, { y: -0.6 })); b.add(M(jit(G.dod(0.36), 0.06, 14 + l), CRISTAL, { y: -1.0 }));
      for (let i = 0; i < 3; i++) b.add(M(G.cono(0.08, 0.4, 4), 0xf4eeff, { y: -1.0 + i * 0.2, x: 0.15 * l, rz: -l * (0.6 + i * 0.4) })); B.push(b); }
    const P = []; for (const l of [-1, 1]) { const p = grp(0.28 * l, 0.75, 0); c.add(p); p.add(M(jit(G.dod(0.24), 0.05, 16 + l), CRISTAL_OSC, { y: -0.4, s: [1, 1.5, 1] })); P.push(p); }
    anim = (t, e) => { const v = e === "mover" ? 1 : 0; P[0].rotation.x = Math.sin(t * 4) * 0.4 * v; P[1].rotation.x = -Math.sin(t * 4) * 0.4 * v;
      B[0].rotation.x = e === "atacar" ? -2 + Math.sin(t * 10) * 0.8 : -Math.sin(t * 4) * 0.3 * v; B[1].rotation.x = e === "atacar" ? -2 + Math.sin(t * 10) * 0.8 : Math.sin(t * 4) * 0.3 * v;
      cuerpo.position.y = 1.3 + Math.sin(t * 2) * 0.03; };
  } else if (tipo === "fatuo") {
    const c = grp(0, 1.4, 0); g.add(c);
    const n = new THREE.Mesh(G.ico(0.38, 1), new THREE.MeshStandardMaterial({ color: 0x2aa8a8, emissive: 0x14687a, emissiveIntensity: 1.0, flatShading: true }));
    c.add(n); const nucleo = M(G.ico(0.18), 0xffffff, { borde: 0, o: { emissive: 0xc0fff0, emissiveIntensity: 2 } }); c.add(nucleo);
    const anillos = []; for (let i = 0; i < 4; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(0.3 + i * 0.07, 0.06 - i * 0.008, 3, 14, Math.PI * 1.2), mat(i % 2 ? 0x14687a : 0x7ff0e0, { emissive: i % 2 ? 0x0a4050 : 0x19bd9b, emissiveIntensity: 1 })); a.rotation.z = i * 1.6; anillos.push(a); c.add(a); }
    for (let i = 0; i < 10; i++) { const g2 = M(G.ico(0.04), 0xbffff0, { x: Math.cos(i) * 0.7, y: Math.sin(i * 1.7) * 0.5, z: Math.sin(i) * 0.3, borde: 0, o: { emissive: 0x7ff0e0, emissiveIntensity: 1.5 } }); c.add(g2); }
    const luz = new THREE.PointLight(0x40ffd0, 3, 7); c.add(luz);
    anim = (t) => { c.position.y = 1.4 + Math.sin(t * 2.5) * 0.25; anillos.forEach((a, i) => { a.rotation.z = i * 1.6 + t * (1.5 + i * 0.3); }); n.rotation.y = t; };
  } else if (tipo === "raiz" || tipo === "treant" || tipo === "hidra") {
    const esc = tipo === "treant" ? 1.9 : tipo === "hidra" ? 1.6 : 1; const c = grp(); g.add(c); c.scale.setScalar(esc);
    const B = [], PR = [];
    if (tipo !== "hidra") {
      const TR = tipo === "treant", CCL = 0xa48c6c, HUECO = 0x3a2e26, gr = TR ? 1.25 : 1;
      const parche = (p, x, y, z, s, sd, col = MUSGO, e = [1.25, 0.55, 1.1]) => p.add(M(jit(G.dod(s), 0.03, sd), col, { x, y, z, s: e, borde: 0.012 }));
      // montículo de tierra con musgo y piedras (solo raiz)
      if (!TR) { c.add(M(jit(G.cil(1.05, 1.4, 0.16, 9), 0.06, 70), 0x5e4e3c, { y: 0.07, borde: 0.012 }));
        c.add(M(jit(G.cil(0.6, 0.95, 0.14, 8), 0.05, 71), 0x6e5c44, { y: 0.17, borde: 0.01 }));
        for (let i = 0; i < 6; i++) { const a = 0.5 + i * 1.07, d = 0.78 + (i % 2) * 0.2; parche(c, Math.sin(a) * d, 0.16, Math.cos(a) * d, 0.14, 72 + i, i % 2 ? MUSGO_OSC : MUSGO, [1.3, 0.3, 1]); }
        for (let i = 0; i < 4; i++) { const a = 1.1 + i * 1.6; c.add(M(jit(G.dod(0.07), 0.02, 80 + i), 0x8a8478, { x: Math.sin(a) * 1.1, y: 0.15, z: Math.cos(a) * 1.1, borde: 0.008 })); } }
      const k = grp(0, TR ? 0 : 0.14, 0); c.add(k);
      // piernas-tocón y base
      for (const l of [-1, 1]) { const p = grp(0.24 * l, 0.8, 0.02); k.add(p); PR.push(p);
        p.add(M(jit(G.cil(0.26, 0.3, 0.5, 6), 0.05, 50 + l), CORTEZA, { y: -0.22, rz: -0.1 * l }));
        p.add(M(jit(G.cil(0.27, 0.42, 0.4, 7), 0.05, 52 + l), CORTEZA_OSC, { y: -0.6, x: 0.05 * l })); }
      k.add(M(jit(G.cil(0.3, 0.5, 0.5, 7), 0.05, 53), CORTEZA_OSC, { y: 0.27 }));
      // raíces gruesas en abanico
      for (let i = 0; i < 9; i++) { const a = 0.35 + i / 9 * Math.PI * 2, d = i % 2 ? 1 : -1, r = grp(); r.rotation.y = a; r.scale.setScalar(0.85 + (i % 3) * 0.13); k.add(r);
        r.add(M(jit(G.cil(0.14, 0.085, 0.68, 5), 0.02, 54 + i), i % 2 ? CORTEZA : CORTEZA_OSC, { y: 0.3, z: 0.45, rx: -0.895 }));
        r.add(M(G.cono(0.085, 0.52, 5), CORTEZA_OSC, { x: -0.12 * d, y: 0.07, z: 0.9, rx: Math.PI / 2 + 0.12, rz: 0.5 * d }));
        if (i % 3 === 0) r.add(M(G.cono(0.03, 0.26, 4), CORTEZA_OSC, { y: 0.24, z: 0.62, rx: 0.5 }));
        if (i % 2 === 0) parche(r, 0, 0.33, 0.5, 0.1, 90 + i, i % 4 ? MUSGO : MUSGO_OSC); }
      // tronco grueso retorcido, pecho encorvado y joroba
      k.add(M(jit(G.cil(0.4, 0.44, 0.7, 7), 0.07, 18), CORTEZA, { y: 0.95, z: 0.03, rx: 0.12, ry: 0.3 }));
      k.add(M(jit(G.dod(0.5), 0.08, 43), CORTEZA, { y: 1.45, z: 0.12, s: [1.3, 0.95, 1.0] }));
      k.add(M(jit(G.dod(0.42), 0.07, 44), CORTEZA_OSC, { y: 1.66, z: -0.18, s: [1.55, 0.8, 1.05] }));
      k.add(M(jit(G.cil(0.27, 0.36, 0.4, 6), 0.04, 45), CORTEZA, { y: 1.72, z: 0.24, rx: 0.5 }));
      for (let i = 0; i < 8; i++) { const v = grp(0, 0.95, 0.03); v.rotation.y = i * 0.785 + 0.2; k.add(v);
        v.add(M(G.caja(0.08, 0.8, 0.09), i % 2 ? CCL : CORTEZA_OSC, { z: 0.385, rz: 0.3, borde: 0.01 })); }
      parche(k, 0, 1.97, -0.2, 0.3, 46, MUSGO, [1.5, 0.5, 1.0]); parche(k, -0.36, 1.0, 0.2, 0.12, 47, MUSGO_OSC, [0.7, 1.1, 1]); parche(k, 0.48, 1.3, 0.36, 0.13, 48, MUSGO, [0.8, 1.1, 0.7]);
      // cara de anciano tallada: ceño, ojos hundidos, nariz, bigote y barba de musgo, astas de rama
      const cara = grp(0, 1.86, 0.42); cara.rotation.x = 0.12; k.add(cara);
      cara.add(M(jit(G.dod(0.3), 0.05, 19), CORTEZA, { s: [0.95, 1.2, 0.95] }));
      cara.add(M(G.cil(0.04, 0.075, 0.3, 4), CCL, { y: -0.08, z: 0.3, rx: -0.25 }));
      cara.add(M(G.caja(0.17, 0.04, 0.08), HUECO, { y: -0.2, z: 0.22, borde: 0 }));
      for (const l of [-1, 1]) { cara.add(M(jit(G.caja(0.2, 0.085, 0.14), 0.02, 30 + l), CORTEZA_OSC, { x: 0.115 * l, y: 0.1, z: 0.23, rz: 0.35 * l }));
        cara.add(M(G.caja(0.12, 0.075, 0.06), HUECO, { x: 0.105 * l, y: 0.015, z: 0.25, borde: 0 }));
        cara.add(M(G.esf(0.035, 4, 3), 0xc8e070, { x: 0.105 * l, y: 0.01, z: 0.275, borde: 0, o: { emissive: 0x90b040, emissiveIntensity: 0.9 } }));
        cara.add(M(jit(G.dod(0.09), 0.02, 32 + l), CORTEZA, { x: 0.17 * l, y: -0.1, z: 0.17 }));
        cara.add(M(G.cono(0.055, 0.26, 4), MUSGO, { x: 0.1 * l, y: -0.25, z: 0.23, rz: -2.75 * l }));
        cara.add(M(jit(G.cono(0.12, 0.45, 5), 0.03, 34 + l), MUSGO, { x: 0.15 * l, y: -0.45, z: 0.15, rx: Math.PI - 0.1, rz: -0.25 * l }));
        parche(cara, 0.22 * l, 0.18, 0.02, 0.13, 36 + l, MUSGO_OSC, [0.7, 1.2, 1]); }
      cara.add(M(jit(G.cono(0.2, 0.75, 6), 0.04, 20), MUSGO_OSC, { y: -0.68, z: 0.17, rx: Math.PI - 0.12 }));
      parche(cara, 0, 0.3, -0.03, 0.27, 21, MUSGO, [1.2, 0.6, 1.1]);
      for (const l of [-1, 1]) { const h = grp(0.16 * l, 0.3, -0.06); h.rotation.z = -0.55 * l; cara.add(h);
        h.add(M(G.cil(0.04, 0.07, 0.5, 5), CORTEZA_OSC, { y: 0.2 }));
        h.add(M(G.cono(0.035, 0.3, 4), CORTEZA_OSC, { x: 0.11 * l, y: 0.36, rz: -0.9 * l }));
        const h2 = grp(0, 0.43, 0); h2.rotation.z = 0.7 * l; h.add(h2);
        h2.add(M(G.cil(0.028, 0.042, 0.4, 5), CORTEZA_OSC, { y: 0.18 }));
        h2.add(M(G.cono(0.028, 0.22, 4), CORTEZA_OSC, { y: 0.47 }));
        h2.add(M(G.cono(0.028, 0.24, 4), CORTEZA_OSC, { x: 0.09 * l, y: 0.24, rz: -0.9 * l }));
        h2.add(M(G.cono(0.022, 0.16, 4), CORTEZA_OSC, { x: -0.05 * l, y: 0.12, rz: 0.8 * l })); }
      // brazos muy gruesos y nudosos hasta el suelo, hombros altos con musgo y dedos-ramita
      for (const l of [-1, 1]) { const b = grp(0.74 * l, 1.7, 0.05); b.rotation.z = 0.18 * l; b.scale.set(gr, 1, gr); k.add(b);
        b.add(M(jit(G.dod(0.34), 0.06, 60 + l), CORTEZA, { s: [1.1, 0.95, 1.1] }));
        parche(b, 0.02 * l, 0.27, -0.02, 0.3, 61 + l, MUSGO, [1.2, 0.5, 1.1]); parche(b, 0.32 * l, 0.1, 0.05, 0.15, 63 + l, MUSGO_OSC, [0.7, 1.1, 1.1]);
        b.add(M(jit(G.cil(0.25, 0.2, 0.7, 6), 0.05, 64 + l), CORTEZA, { y: -0.33 }));
        b.add(M(jit(G.dod(0.25), 0.05, 66 + l), CORTEZA_OSC, { y: -0.66 }));
        b.add(M(jit(G.dod(0.1), 0.02, 68 + l), CCL, { x: 0.2 * l, y: -0.3, z: 0.08 }));
        const an = grp(0, -0.66, 0); an.rotation.z = -0.3 * l; an.rotation.x = -0.4; b.add(an);
        an.add(M(jit(G.cil(0.2, 0.27, 0.62, 6), 0.05, 62 + l), CORTEZA_OSC, { y: -0.31 }));
        an.add(M(jit(G.dod(0.28), 0.05, 74 + l), CORTEZA, { y: -0.62, s: [1.1, 0.9, 1] }));
        parche(an, 0.2 * l, -0.3, 0, 0.13, 76 + l, MUSGO, [0.6, 1.2, 1.1]);
        for (let i = 0; i < 3; i++) an.add(M(G.caja(0.05, 0.5, 0.05), CCL, { x: (i - 1) * 0.13, y: -0.32, z: 0.2 - Math.abs(i - 1) * 0.05, rz: (i - 1) * 0.1, borde: 0 }));
        for (let f = 0; f < 4; f++) { const fx = (f - 1.5) * 0.12, fz = (f % 2) * 0.1 - 0.02;
          an.add(M(G.cil(0.065, 0.04, 0.3, 5), CORTEZA_OSC, { x: fx, y: -0.82, z: fz, rz: (f - 1.5) * 0.12 }));
          an.add(M(G.cono(0.04, 0.2, 4), CORTEZA_OSC, { x: fx + (f - 1.5) * 0.03, y: -1.03, z: fz, rx: Math.PI })); }
        B.push(b); }
    }
    if (tipo === "hidra") c.add(M(jit(G.cil(0.45, 0.7, 0.6, 7), 0.06, 42), 0x4a6a3a, { y: 0.3 }));
    const nb = tipo === "hidra" ? 5 : 0;
    for (let i = 0; i < nb; i++) {
      const l = i % 2 ? 1 : -1;
      const b = grp(tipo === "hidra" ? Math.sin((i - 2) * 0.6) * 0.45 : 0.42 * l, tipo === "hidra" ? 0.5 : 1.15, tipo === "hidra" ? Math.cos((i - 2) * 0.6) * 0.2 - 0.1 : 0); c.add(b); if (tipo === "hidra") b.rotation.z = -(i - 2) * 0.35;
      let pr = b; const seg = tipo === "hidra" ? 5 : 3;
      for (let j = 0; j < seg; j++) { const s = grp(0, 0, 0); pr.add(s); s.rotation.z = tipo === "hidra" ? 0 : -l * 0.35; s.rotation.x = tipo === "hidra" ? (j < 2 ? -0.2 : 0.35) : 0;
        s.add(M(G.cil(0.11 - j * 0.012, 0.14 - j * 0.012, 0.42, 6), tipo === "hidra" ? (j % 2 ? 0x2ab0a0 : 0x5a7a44) : CORTEZA_OSC, { y: tipo === "hidra" ? 0.21 : -0.21 }));
        const n = grp(0, tipo === "hidra" ? 0.42 : -0.42, 0); s.add(n); pr = n; }
      if (tipo === "hidra") { pr.add(M(jit(G.caja(0.22, 0.18, 0.3), 0.03, 21 + i), 0x5a7a44, { z: 0.08 })); pr.add(M(G.caja(0.14, 0.08, 0.26), 0x4a6a3a, { z: 0.3, y: -0.04 })); pr.add(M(G.caja(0.12, 0.04, 0.2), 0x3a1a1a, { z: 0.28, y: -0.1, rx: 0.3 }));
        for (const k of [-1, 1]) pr.add(M(G.cono(0.03, 0.22, 4), 0xd8c8a0, { x: 0.08 * k, y: 0.1, z: -0.1, rx: -1.0 }));
        for (const k of [-1, 1]) pr.add(M(G.esf(0.035, 4, 3), 0x60ffe0, { x: 0.08 * k, y: 0.06, z: 0.2, borde: 0, o: { emissive: 0x40ffd0, emissiveIntensity: 1.5 } })); }
      else for (let k = 0; k < 3; k++) pr.add(M(G.cono(0.03, 0.22, 3), CORTEZA_OSC, { x: (k - 1) * 0.05, y: -0.1, rx: Math.PI + (k - 1) * 0.3 }));
      B.push(b);
    }
    if (tipo === "hidra") { const charco = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.08, 12), mat(0x19bd9b, { emissive: 0x19bd9b, emissiveIntensity: 1.0 }));
      for (let k = 1; k < 3; k++) { const o2 = new THREE.Mesh(new THREE.TorusGeometry(0.6 + k * 0.35, 0.03, 3, 20), mat(0x9ff8e0, { emissive: 0x7ff0d0, emissiveIntensity: 1 })); o2.rotation.x = Math.PI / 2; o2.position.y = 0.09; c.add(o2); } charco.position.y = 0.04; c.add(charco); }
    const am = tipo === "hidra" ? 1 : 0.4;
    anim = (t, e) => { B.forEach((b, i) => { b.rotation.x = (e === "atacar" ? -0.6 : 0) + Math.sin(t * 2 + i) * 0.25 * am; b.rotation.y = Math.sin(t * 1.3 + i * 2) * 0.3 * am; });
      if (tipo !== "hidra") { c.rotation.z = Math.sin(t * 3) * (e === "mover" ? 0.05 : 0.015); PR.forEach((p, i) => p.rotation.x = e === "mover" ? Math.sin(t * 3 + i * Math.PI) * 0.2 : 0); } };
  } else if (tipo === "cangrejo" || tipo === "centinela") {
    if (tipo === "centinela") {
      const c = grp(); g.add(c); c.scale.setScalar(1.8);
      const RC = 0x8e9aa4, RO = 0x687480, RL = 0xaab4ba, TELA = 0x7a6a56, TELA_OSC = 0x64564a, CORAL = [0xf07848, 0xe8608a, 0xa070d0, 0xf4a058];
      let nc = 0; // coral grueso ramificado (tronco -> 2 ramas -> 4 puntas redondeadas)
      const rama = (p, len, r, n, col) => { p.add(M(G.cil(r * 0.8, r, len, 5), col, { y: len / 2 - 0.02, borde: 0.012 }));
        if (n <= 0) { p.add(M(G.ico(r * 0.95), col, { y: len - 0.02, borde: 0.012 })); return; }
        for (const a of n > 1 ? [-0.6, 0.55] : [-0.5, 0.65]) { const q = grp(0, len - 0.04, 0); q.rotation.set(n > 1 ? 0 : a * 0.6, 0, a); p.add(q); rama(q, len * 0.72, r * 0.8, n - 1, col); } };
      const coral = (p, x, y, z, s = 1, rx = 0, rz = 0) => { const q = grp(x, y, z); q.rotation.set(rx, 0, rz); q.scale.setScalar(s); p.add(q);
        const q2 = grp(); q2.rotation.y = nc * 1.3; q.add(q2); rama(q2, 0.2, 0.06, 2, CORAL[nc++ % 4]); };
      const musgo = (p, x, y, z, s, sd, e = [1.3, 0.35, 1], rx = 0) => p.add(M(jit(G.dod(s), 0.02, sd), 0x8a9a48, { x, y, z, rx, s: e, borde: 0.008 }));
      const cuerpo = grp(0, 1.0, 0); c.add(cuerpo);
      cuerpo.add(M(jit(G.cil(0.3, 0.27, 0.34, 7), 0.04, 21), RO, { y: 0.02 }));
      cuerpo.add(M(jit(G.dod(0.5), 0.08, 22), RC, { y: 0.5, s: [1.3, 0.95, 0.9] }));
      // placas de pecho y abdomen
      for (const l of [-1, 1]) cuerpo.add(M(jit(G.caja(0.34, 0.28, 0.14), 0.03, 23 + l), RL, { x: 0.19 * l, y: 0.62, z: 0.33, rx: -0.12, ry: 0.2 * l }));
      cuerpo.add(M(jit(G.caja(0.36, 0.17, 0.12), 0.03, 25), RC, { y: 0.36, z: 0.33 }));
      cuerpo.add(M(jit(G.caja(0.3, 0.15, 0.12), 0.03, 26), RL, { y: 0.19, z: 0.28 }));
      cuerpo.add(M(G.cil(0.05, 0.05, 0.04, 6), RO, { y: 0.49, z: 0.4, rx: Math.PI / 2, borde: 0.008 }));
      musgo(cuerpo, 0.3, 0.72, 0.385, 0.1, 60, [1.3, 0.35, 1], Math.PI / 2); musgo(cuerpo, -0.1, 0.36, 0.39, 0.08, 61, [1.3, 0.35, 1], Math.PI / 2);
      // cinturón de piedra y faldón de tela raído
      cuerpo.add(M(jit(G.caja(0.62, 0.12, 0.5), 0.02, 27), RO, { y: -0.1 }));
      cuerpo.add(M(G.caja(0.14, 0.14, 0.06), RL, { y: -0.1, z: 0.26 }));
      cuerpo.add(M(G.caja(0.32, 0.36, 0.04), TELA, { y: -0.32, z: 0.26, rx: -0.06, borde: 0.012 }));
      for (let i = 0; i < 4; i++) { const h = 0.12 + (i * 7 % 3) * 0.07; cuerpo.add(M(G.caja(0.085, h, 0.035), i % 2 ? TELA_OSC : TELA, { x: (i - 1.5) * 0.08, y: -0.47 - h / 2, z: 0.272, borde: 0.01 })); }
      cuerpo.add(M(G.caja(0.3, 0.34, 0.04), TELA_OSC, { y: -0.31, z: -0.25, borde: 0.012 }));
      // cabeza con casco de roca, visera y ojos hundidos
      const cab = grp(0, 0.93, 0.16); cuerpo.add(cab);
      cab.add(M(G.cil(0.17, 0.22, 0.2, 6), RO, { y: -0.12 }));
      cab.add(M(jit(G.caja(0.3, 0.3, 0.3), 0.03, 28), RC, { y: 0.05 }));
      cab.add(M(jit(G.dod(0.21), 0.03, 29), RO, { y: 0.2, z: -0.02, s: [1.05, 0.6, 1.05] }));
      cab.add(M(G.caja(0.07, 0.1, 0.3), RL, { y: 0.31, z: -0.02 }));
      cab.add(M(G.caja(0.36, 0.08, 0.12), RO, { y: 0.115, z: 0.15, rx: 0.15 }));
      cab.add(M(G.caja(0.25, 0.09, 0.03), 0x1e2428, { y: 0.035, z: 0.15, borde: 0 }));
      for (const l of [-1, 1]) { cab.add(M(G.caja(0.06, 0.03, 0.03), 0x9ffff0, { x: 0.07 * l, y: 0.035, z: 0.158, borde: 0, o: { emissive: 0x40f0e0, emissiveIntensity: 1.8 } }));
        cab.add(M(G.caja(0.08, 0.22, 0.13), RO, { x: 0.145 * l, y: -0.03, z: 0.14 })); }
      cab.add(M(G.caja(0.055, 0.2, 0.07), RL, { y: 0.02, z: 0.18 }));
      cab.add(M(G.caja(0.2, 0.09, 0.08), RL, { y: -0.09, z: 0.15 }));
      // racimos de coral en lo alto del torso, espalda y costados
      for (const [x, y, z, s, rx, rz] of [[0.3, 0.8, -0.08, 1.1, -0.2, -0.25], [-0.3, 0.8, -0.1, 1.0, -0.3, 0.3], [0, 0.78, -0.3, 1.5, -0.7, 0.1], [0.3, 0.55, -0.34, 1.2, -1.1, -0.3], [-0.28, 0.5, -0.34, 1.3, -1.2, 0.3], [0.05, 0.3, -0.31, 1.0, -1.3, 0], [-0.34, 0.36, 0.26, 0.6, 0.9, 0.4], [0.36, 0.3, 0.24, 0.55, 1.0, -0.5]]) coral(cuerpo, x, y, z, s, rx, rz);
      // brazos: hombreras de placas, brazal y puño enorme
      const B = []; for (const l of [-1, 1]) { const b = grp(0.76 * l, 0.68, 0); b.rotation.z = 0.12 * l; cuerpo.add(b);
        b.add(M(jit(G.dod(0.34), 0.06, 24 + l), RC, { s: [1.05, 0.95, 1.1] }));
        b.add(M(jit(G.caja(0.58, 0.13, 0.64), 0.04, 34 + l), RL, { x: 0.02 * l, y: 0.27, rz: -0.25 * l }));
        b.add(M(jit(G.caja(0.46, 0.13, 0.58), 0.04, 36 + l), RC, { x: 0.24 * l, y: 0.12, rz: -0.75 * l }));
        b.add(M(jit(G.caja(0.34, 0.11, 0.52), 0.04, 38 + l), RO, { x: 0.33 * l, y: -0.08, rz: -1.2 * l }));
        for (const [x, y, z, s, rx, rz] of [[0, 0.3, -0.14, 1.5, -0.15, 0.1], [-0.16, 0.34, 0.12, 1.1, 0.2, 0.35], [0.2, 0.24, 0.1, 1.2, 0.1, -0.5], [0.36, 0.06, -0.12, 1.0, -0.2, -1.0], [0.25, -0.72, -0.05, 1.0, 0, -1.25], [0, -0.66, -0.2, 0.9, -1.1, 0], [0.12, -0.9, -0.1, 0.8, -0.4, -0.5]]) coral(b, x * l, y, z, s, rx, rz * l);
        musgo(b, 0.1 * l, 0.32, 0.15, 0.12, 62 + l); musgo(b, -0.1 * l, -0.84, 0.12, 0.11, 64 + l);
        b.add(M(jit(G.cil(0.16, 0.15, 0.4, 6), 0.03, 26 + l), RO, { y: -0.34 }));
        b.add(M(jit(G.dod(0.18), 0.03, 40 + l), RC, { y: -0.54 }));
        b.add(M(jit(G.cil(0.2, 0.26, 0.42, 6), 0.04, 27 + l), RC, { y: -0.76 }));
        b.add(M(jit(G.caja(0.3, 0.2, 0.3), 0.03, 42 + l), RL, { x: 0.12 * l, y: -0.74, rz: 0.1 * l }));
        b.add(M(jit(G.dod(0.37), 0.06, 46 + l), RC, { y: -1.14, s: [1.05, 0.95, 1.1] }));
        for (let i = -1; i <= 1; i++) b.add(M(jit(G.caja(0.16, 0.16, 0.16), 0.02, 50 + i), RL, { x: i * 0.17, y: -1.3, z: 0.22, rx: 0.3 }));
        b.add(M(G.cil(0.035, 0.06, 0.08, 6), 0xd8d2c4, { x: 0.1 * l, y: -1.0, z: 0.31, rx: Math.PI / 2, borde: 0.008 }));
        b.add(M(G.cil(0.03, 0.05, 0.08, 6), 0xd8d2c4, { x: -0.08 * l, y: -1.1, z: 0.33, rx: Math.PI / 2, borde: 0.008 })); B.push(b); }
      // piernas con rodillera y pie de losa
      const P = []; for (const l of [-1, 1]) { const p = grp(0.26 * l, 0.8, 0); c.add(p);
        p.add(M(jit(G.cil(0.19, 0.16, 0.42, 6), 0.04, 28 + l), RO, { y: -0.2 }));
        p.add(M(jit(G.caja(0.24, 0.2, 0.16), 0.03, 48 + l), RL, { y: -0.4, z: 0.13, rx: -0.15 }));
        p.add(M(jit(G.cil(0.17, 0.22, 0.38, 6), 0.04, 30 + l), RC, { y: -0.58 }));
        p.add(M(jit(G.caja(0.36, 0.15, 0.48), 0.03, 32 + l), RO, { y: -0.725, z: 0.07 }));
        p.add(M(jit(G.caja(0.3, 0.1, 0.2), 0.02, 52 + l), RL, { y: -0.66, z: 0.2, rx: 0.35 }));
        coral(p, 0.17 * l, -0.56, -0.02, 0.8, 0, -1.15 * l); coral(p, 0.05 * l, -0.66, 0.24, 0.6, 0.5, -0.3 * l);
        musgo(p, -0.02 * l, -0.4, 0.215, 0.09, 56 + l, [1.3, 0.35, 1], Math.PI / 2); P.push(p); }
      anim = (t, e) => { const v = e === "mover" ? 1 : 0; P[0].rotation.x = Math.sin(t * 4) * 0.4 * v; P[1].rotation.x = -Math.sin(t * 4) * 0.4 * v;
        B.forEach((b, i) => b.rotation.x = e === "atacar" ? -1.8 + Math.sin(t * 9 + i) * 0.7 : Math.sin(t * 4 + i * 3) * 0.3 * v); };
    } else {
      const c = grp(0, 0.45, 0); g.add(c);
      c.add(M(jit(G.dod(0.5), 0.08, 30), PIEDRA_GRIS, { s: [1.5, 0.55, 1.1] }));
      for (const [tx, tz] of [[-0.3, -0.1], [0.28, 0.05]]) c.add(M(jit(G.caja(0.22, 0.32, 0.22), 0.04, 31), PIEDRA_OSC, { x: tx, y: 0.32, z: tz }));
      for (const l of [-1, 1]) { c.add(M(G.cil(0.02, 0.025, 0.2, 4), PIEDRA_OSC, { x: 0.12 * l, y: 0.2, z: 0.4 })); c.add(M(G.esf(0.05, 5, 4), 0x202020, { x: 0.12 * l, y: 0.32, z: 0.4, borde: 0.01 })); }
      c.add(M(G.caja(0.3, 0.06, 0.3), MUSGO, { y: 0.32, x: 0.2, borde: 0.01 }));
      
      const pinzas = []; for (const l of [-1, 1]) { const p = grp(0.45 * l, 0, 0.3); c.add(p); p.add(M(G.cil(0.06, 0.05, 0.3, 4), PIEDRA_OSC, { z: 0.15, rx: Math.PI / 2 }));
        p.add(M(jit(G.caja(0.24, 0.16, 0.3), 0.03, 32 + l), 0xd8b890, { z: 0.38 })); p.add(M(G.cono(0.05, 0.24, 4), 0xd8b890, { z: 0.6, x: 0.06, rx: Math.PI / 2 })); p.add(M(G.cono(0.04, 0.2, 4), 0xc8a880, { z: 0.56, x: -0.07, rx: Math.PI / 2, rz: -0.4 })); pinzas.push(p); }
      const P = patas(c, 4, { x0: 0.55, y: -0.05, z0: -0.3, dz: 0.16, r: 0.045, l: 0.55, c: PIEDRA_OSC, abre: 1.1 });
      anim = (t, e) => { const v = e === "mover" ? 1 : 0; P.forEach(p => p.rotation.x = Math.sin(t * 12 + p.userData.fase) * 0.35 * v);
        pinzas.forEach((p, i) => p.rotation.x = e === "atacar" ? -0.5 + Math.sin(t * 12 + i) * 0.5 : 0); };
    }
  }
  g.traverse(o => { if (o.isMesh && o.material !== MAT_CONTORNO) o.castShadow = true; });
  g.userData.anim = anim; return g;
}

// Isla flotante: roca gris facetada que se estrecha hacia abajo, hierba encima, un arco en ruinas con cristales y niebla debajo
function crearIsla(v) {
  const g = grp(), r = rng(v * 97 + 5), R = 6 + r() * 5, GR = 0x9aa4a8, GR_OSC = 0x78848a;
  [[1, -0.35, 0], [0.74, -0.85, 0.1], [0.46, -1.3, -0.08], [0.24, -1.7, 0.05]].forEach(([k, y, x], n) => g.add(M(jit(G.dod(R * k), R * k * 0.16, v * 7 + n), n % 2 ? GR_OSC : GR, { x: x * R, y: y * R, s: [1, 0.55, 1], borde: 0.06 })));
  g.add(M(jit(G.cil(R * 1.0, R * 0.92, R * 0.14, 8), R * 0.04, v + 62), 0x7fa068, { y: R * 0.02, borde: 0.06 }));
  for (let i = 0; i < 5; i++) g.add(M(jit(G.dod(R * 0.16), R * 0.03, v + 70 + i), 0x8fb074, { x: Math.cos(i * 1.3) * R * 0.6, y: R * 0.1, z: Math.sin(i * 1.3) * R * 0.6, s: [1.4, 0.4, 1.4], borde: 0 }));
  // arco de piedra: dos pilares y dovelas en semicírculo; al lado, un arco pequeño
  const arco = (x, z, k) => { const a = grp(x, R * 0.1, z); a.scale.setScalar(k); g.add(a);
    for (const l of [-1, 1]) { a.add(bloque(0.5, 0.8, 0.6, RUINA, { x: 1.05 * l, y: 0.4 })); a.add(bloque(0.46, 0.8, 0.56, RUINA_CLARA, { x: 1.05 * l, y: 1.2 })); }
    for (let i = 0; i <= 6; i++) { const an = Math.PI * i / 6; a.add(bloque(0.5, 0.52, 0.6, i % 2 ? RUINA : RUINA_CLARA, { x: Math.cos(an) * 1.05, y: 1.7 + Math.sin(an) * 1.05, rz: an - Math.PI / 2 })); } };
  arco(-R * 0.15, 0, R * 0.2); arco(R * 0.38, -R * 0.2, R * 0.11);
  for (let i = 0; i < 4; i++) g.add(M(G.cil(R * 0.015, R * 0.05, R * (0.22 + r() * 0.16), 6), CRIS_AZ, { x: R * (0.25 + r() * 0.4) * (i % 2 ? 1 : -1), y: R * 0.2, z: R * (r() - 0.3) * 0.7, rz: (r() - 0.5) * 0.4, borde: 0.03, o: { emissive: 0x4fa0d0, emissiveIntensity: 0.8 } }));
  const niebla = new THREE.MeshBasicMaterial({ color: 0xf2f6f8, transparent: true, opacity: 0.75, depthWrite: false });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(G.esf(R * (0.5 + r() * 0.3), 8, 5), niebla); m.position.set((r() - 0.5) * R * 1.3, -R * (1.75 + r() * 0.2), (r() - 0.5) * R * 0.8); m.scale.set(1.5, 0.35, 1.2); g.add(m); }
  return g;
}

// ---------------------------------------------------------------- DECORADO
// Variantes cacheadas: se clonan (comparten geometría y material).
const cacheDeco = new Map();
export function limpiarCacheDeco() { cacheDeco.clear(); }
export function deco(tipo, variante = 0) {
  const k = tipo + variante;
  if (!cacheDeco.has(k)) cacheDeco.set(k, crearDeco(tipo, variante));
  return cacheDeco.get(k).clone();
}
function sinBorde(o) { return { ...o, borde: 0 }; }
function crearDeco(tipo, v) {
  if (tipo === "arco" || tipo === "columna" || tipo === "cristal") { const i = instanciar(tipo); if (i) { i.obj.userData.solido = tipo === "cristal" ? 0.5 : 0.6; if (tipo === "cristal") i.obj.userData.recurso = "cristal"; return i.obj; } }
  if (tipo === "isla-flotante") return crearIsla(v);
  if (tipo === "arco") { const a = grp(); for (const x of [-1.4, 1.4]) { const c = columnaRuina(2.6, 0.32); c.position.x = x; a.add(c); } a.add(bloque(3.8, 0.5, 0.8, RUINA_CLARA, { y: 3.4 })); a.userData.solido = 0.6; return a; }
  if (tipo === "columna") { const c = columnaRuina(2.2 + (v % 3) * 0.8, 0.34, v % 2 === 1); c.userData.solido = 0.5; return c; }
  const g = grp(), r = rng(v * 131 + tipo.length * 17 + 3);
  const B = (geo, c, o = {}) => g.add(M(geo, c, sinBorde(o)));
  switch (tipo) {
    case "arbol": { // copa redonda facetada, tronco retorcido
      const h = 2.6 + r() * 1.2;
      B(jit(G.cil(0.22, 0.38, h, 6), 0.12, v + 40), CORTEZA, { y: h / 2 });
      B(jit(G.cil(0.1, 0.15, 1.1, 5), 0.06, v + 41), CORTEZA, { x: 0.45, y: h * 0.7, rz: -0.8 });
      const verdes = [0x3f8a3a, 0x4f9a40, 0x2f6e34];
      for (let i = 0; i < 3; i++) B(jit(G.ico(1.2 - i * 0.2, 0), 0.25, v * 3 + i), verdes[i], { x: (r() - .5) * 1.2, y: h + 0.4 + i * 0.45, z: (r() - .5) * 1.2, s: [1, 0.8, 1] });
      g.userData.solido = 0.5; g.userData.recurso = "madera"; break;
    }
    case "pino": {
      B(G.cil(0.14, 0.2, 1.2, 5), CORTEZA_OSC, { y: 0.6 });
      for (let i = 0; i < 3; i++) B(jit(G.cono(1.3 - i * 0.32, 1.5, 7), 0.12, v + i + 50), [0x1e5a3a, 0x105f42, 0x2a6e48][i], { y: 1.4 + i * 0.95 });
      g.userData.solido = 0.4; g.userData.recurso = "madera"; break;
    }
    case "seta": for (let i = 0; i < 3; i++) { const x = (r() - .5) * 0.7, z = (r() - .5) * 0.7, s = 0.5 + r() * 0.6;
      B(G.cil(0.06 * s, 0.08 * s, 0.4 * s, 5), 0xe8dcc0, { x, z, y: 0.2 * s }); B(G.esf(0.22 * s, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0xd9583a, { x, z, y: 0.38 * s }); } break;
    case "helecho": for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B(G.cono(0.12, 0.8, 3), 0x4f9a40, { x: Math.cos(a) * 0.2, z: Math.sin(a) * 0.2, y: 0.3, rz: Math.cos(a) * 0.8, rx: -Math.sin(a) * 0.8 }); }
      g.userData.recurso = "fibra"; break;
    case "arbusto": B(jit(G.ico(0.6), 0.15, v + 60), 0x3a7a36, { y: 0.4, s: [1.2, 0.7, 1] }); B(jit(G.ico(0.4), 0.1, v + 61), 0x4f9a40, { x: 0.4, y: 0.35 }); break;
    case "roca": B(jit(G.dod(0.8 + r() * 0.6), 0.3, v + 70), PAL.gris, { y: 0.4, s: [1, 0.7, 0.9] }); g.userData.solido = 0.9; break;
    case "luciernaga": { B(G.cil(0.03, 0.04, 0.8, 4), 0x2f6e34, { y: 0.4 }); B(G.ico(0.1), 0x9ff8e0, { y: 0.85, o: { emissive: 0x19bd9b, emissiveIntensity: 1.5 } }); break; }
    case "cristal": { const n = 3 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) { const h = 1 + r() * 2.2; B(G.cono(0.25 + r() * 0.15, h, 5), i % 2 ? 0xd8ccf4 : 0xb8a8e8, { x: (r() - .5) * 1, z: (r() - .5) * 1, y: h / 2 - 0.1, rz: (r() - .5) * 0.6, rx: (r() - .5) * 0.6, o: { emissive: 0x8060c0, emissiveIntensity: 0.25, transparent: true, opacity: 0.9 } }); }
      g.userData.solido = 0.7; g.userData.recurso = "cristal"; break; }
    case "cristalGigante": for (let i = 0; i < 4; i++) { const h = 5 + r() * 5; B(G.cono(0.8 + r() * 0.5, h, 5), i % 2 ? 0xe0d8f8 : 0xc0b0ec, { x: (r() - .5) * 2.5, z: (r() - .5) * 2.5, y: h / 2 - 0.3, rz: (r() - .5) * 0.5, rx: (r() - .5) * 0.5, o: { emissive: 0x8060c0, emissiveIntensity: 0.3 } }); }
      g.userData.solido = 2.2; break;
    case "rocaArena": B(jit(G.dod(1 + r()), 0.4, v + 80), 0xc89a68, { y: 0.5, s: [1.2, 0.8, 1] }); B(jit(G.dod(0.6), 0.2, v + 81), 0xa88058, { x: 0.8, y: 0.3 }); g.userData.solido = 1.1; break;
    case "columna": { B(G.cil(0.4, 0.45, 2.5 + r() * 2, 7), 0xc8c0a8, { y: 1.5 }); B(G.caja(1.1, 0.3, 1.1), 0xb0a890, { y: 0.15 }); g.userData.solido = 0.6; break; }
    case "arbusto_seco": for (let i = 0; i < 5; i++) B(G.cil(0.02, 0.03, 0.7, 3), 0x8a6a48, { y: 0.3, rz: (i - 2) * 0.35, rx: (r() - .5) * 0.6 }); g.userData.recurso = "fibra"; break;
    case "arbolMuerto": { const h = 2.5 + r() * 1.5;
      B(jit(G.cil(0.2, 0.4, h, 5), 0.15, v + 90), 0x4c3a35, { y: h / 2 });
      for (let i = 0; i < 4; i++) B(G.cil(0.05, 0.1, 1.4, 4), 0x5a4438, { x: (r() - .5) * 0.5, y: h * (0.6 + r() * 0.35), rz: (i - 1.5) * 0.9, rx: (r() - .5) * 0.8 });
      for (let i = 0; i < 4; i++) { const a = i * 1.6; B(G.cil(0.05, 0.12, 1.2, 4), 0x4c3a35, { x: Math.cos(a) * 0.45, z: Math.sin(a) * 0.45, y: 0.2, rz: Math.cos(a) * 1.1, rx: -Math.sin(a) * 1.1 }); }
      g.userData.solido = 0.45; g.userData.recurso = "madera"; break; }
    case "juncos": for (let i = 0; i < 7; i++) B(G.cono(0.04, 1 + r() * 0.6, 3), i % 3 ? 0x6a8a3a : 0x5ff0c8, { x: (r() - .5) * 0.6, z: (r() - .5) * 0.6, y: 0.5, o: i % 3 ? {} : { emissive: 0x19bd9b, emissiveIntensity: 0.9 } });
      g.userData.recurso = "fibra"; break;
    case "nenufar": for (let i = 0; i < 3; i++) B(G.cil(0.35, 0.35, 0.04, 7), 0x3a8a4a, { x: (r() - .5) * 1.2, z: (r() - .5) * 1.2, y: 0.02 }); break;
    case "setaBrillante": for (let i = 0; i < 2; i++) { const x = (r() - .5) * 0.5; B(G.cil(0.05, 0.06, 0.5, 4), 0xd8e8d0, { x, y: 0.25 }); B(G.esf(0.2, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0x5ff0c8, { x, y: 0.48, o: { emissive: 0x19bd9b, emissiveIntensity: 1.2 } }); } break;
    case "palmera": { let y = 0; for (let i = 0; i < 5; i++) { B(G.cil(0.14, 0.17, 0.75, 5), i % 2 ? 0x8a6a48 : 0x7a5a3a, { x: i * 0.08, y: y + 0.37 }); y += 0.72; }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B(G.caja(1.6, 0.04, 0.35), 0x4f9a40, { x: 0.4 + Math.cos(a) * 0.7, y: y + 0.1, z: Math.sin(a) * 0.7, ry: -a, rz: -0.35 }); }
      g.userData.solido = 0.35; g.userData.recurso = "madera"; break; }
    case "concha": B(G.cono(0.25, 0.3, 6), 0xf0c8b0, { y: 0.1, rx: Math.PI / 2 }); B(G.cono(0.18, 0.25, 5), 0xe8a890, { x: 0.4, y: 0.08, rx: Math.PI / 2, ry: 1 }); g.userData.recurso = "concha"; break;
    case "coral": for (let i = 0; i < 5; i++) B(G.cono(0.08, 0.6 + r() * 0.4, 4), [0xf07850, 0xe8607a, 0xf0a050][i % 3], { x: (r() - .5) * 0.6, y: 0.3, z: (r() - .5) * 0.6, rz: (r() - .5) * 0.8 }); g.userData.recurso = "concha"; break;
    case "ruinaArco": B(G.caja(0.8, 3.5, 0.8), 0xb0aca0, { x: -1.6, y: 1.75 }); B(G.caja(0.8, 2.6, 0.8), 0xa0a094, { x: 1.6, y: 1.3, rz: 0.08 }); B(G.caja(4.2, 0.7, 0.9), 0xb8b4a8, { y: 3.6, rz: 0.1 }); g.userData.solido = 0.9; break;
    case "hoguera": { for (let i = 0; i < 4; i++) B(G.cil(0.08, 0.08, 0.9, 5), 0x5a3a26, { y: 0.12, rz: Math.PI / 2, ry: i * 0.8 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; B(G.dod(0.15), 0x8a8e88, { x: Math.cos(a) * 0.55, z: Math.sin(a) * 0.55, y: 0.08 }); }
      const f = new THREE.Mesh(G.cono(0.3, 0.8, 5), new THREE.MeshBasicMaterial({ color: 0xffa040 })); f.position.y = 0.45; f.name = "llama"; g.add(f);
      const f2 = new THREE.Mesh(G.cono(0.16, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffe080 })); f2.position.y = 0.35; g.add(f2);
      break; }
    case "obelisco": {
      B(G.cil(2.4, 2.8, 0.6, 8), 0x9a968c, { y: 0.3 }); B(G.cil(1.8, 2.2, 0.5, 8), 0xb0aca0, { y: 0.8 });
      B(jit(G.cil(0.45, 0.75, 6.5, 4), 0.06, 99), 0x6a6e78, { y: 4.2, ry: Math.PI / 4 });
      B(G.cono(0.5, 1.1, 4), 0x5a5e68, { y: 8.0, ry: Math.PI / 4 });
      const runa = new THREE.Mesh(G.caja(0.5, 0.9, 0.05), new THREE.MeshStandardMaterial({ color: 0x19bd9b, emissive: 0x19bd9b, emissiveIntensity: 0.3, flatShading: true }));
      runa.position.set(0, 4.2, 0.62); runa.name = "runa"; g.add(runa);
      g.userData.solido = 1.0; break;
    }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------------------------------------------------------------- MUNDO INFINITO II
const RUINA = 0x9fb0b8, RUINA_OSC = 0x7f9098, RUINA_CLARA = 0xbccad0, MUSGO2 = 0x6f9a4a, TURQ = 0x58e0d8, CRIS_AZ = 0x9fdcff, CRIS_AZ_OSC = 0x5aa8dc;
const sombras = (g) => { g.traverse(o => { if (o.isMesh && o.material !== MAT_CONTORNO && !o.userData.contorno) o.castShadow = true; }); return g; };

// Animación con los clips de un GLB. mapa: estado → { clip, vel }. Devuelve f(t, estado).
function animadorClips(inst, mapa, extra) {
  const mixer = new THREE.AnimationMixer(inst.modelo), acc = {}, porNombre = {};
  for (const c of inst.clips) porNombre[c.name.split("|").pop()] = c;
  for (const [e, d] of Object.entries(mapa)) if (porNombre[d.clip]) { acc[e] = mixer.clipAction(acc[d.clip + "#"] ? porNombre[d.clip].clone() : porNombre[d.clip]); acc[d.clip + "#"] = true; acc[e].timeScale = d.vel || 1; }
  let actual = null, tPrev = null;
  // `fijo` (segundos dentro del clip): el juego lleva el compás del clip, para que el golpe caiga en el instante exacto del daño.
  return (t, estado, fijo) => {
    const dt = tPrev == null ? 0 : Math.min(0.1, Math.max(0, t - tPrev)); tPrev = t;
    const a = acc[estado] || acc.quieto;
    if (a && a !== actual) { a.reset().setEffectiveWeight(1).play(); if (actual) actual.crossFadeTo(a, 0.2, false); actual = a; }
    mixer.update(dt); if (fijo != null && a) { a.time = Math.min(fijo, a.getClip().duration - 0.01); mixer.update(0); }
    if (extra) extra(t, estado, dt);
  };
}
// Halo de luz (efecto, no geometría del modelo): un plano que mira a la cámara con degradado radial aditivo.
let texHalo;
function halo(color, tam) {
  if (!texHalo) { const cv = document.createElement("canvas"); cv.width = cv.height = 64; const x = cv.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); texHalo = new THREE.CanvasTexture(cv); }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texHalo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(tam); sp.userData.sinContorno = true; return sp;
}

const ENEMIGO_GLB = {
  // Fatuo errante: orbe del GLB recoloreado en turquesa emisivo, con halo y estela; flota, late y se lanza al atacar.
  fatuo() {
    const g = grp(), c = grp(0, 1.3, 0), i = instanciar("fatuo"); g.add(c); c.add(i.obj);
    const h = halo(0x58e0d8, 1.25); c.add(h);
    const estela = []; for (let k = 0; k < 5; k++) { const e = halo(0x8ff0e8, 0.75 - k * 0.11); e.position.set(Math.sin(k * 1.3) * 0.16, 0.42 + k * 0.26, -0.05 * k); c.add(e); estela.push(e); }
    g.userData.anim = (t, e) => {
      const ataca = e === "atacar", mueve = e === "mover", p = ataca ? (t * 1.6) % 1 : 0;
      c.position.y = 1.3 + Math.sin(t * 2.2) * 0.12; c.position.z = ataca ? Math.sin(Math.min(1, p * 2) * Math.PI) * 0.7 : 0;
      const s = ataca ? (p < 0.25 ? 1 - p * 1.6 : 0.6 + (p - 0.25) * 0.9) : 1 + Math.sin(t * 3.4) * 0.07; i.obj.scale.setScalar(s);
      i.obj.rotation.set(mueve ? 0.35 : 0, t * 0.9, Math.sin(t * 1.3) * 0.15);
      h.material.opacity = ataca ? 1 : 0.55 + Math.sin(t * 3.4) * 0.15; h.scale.setScalar(ataca ? 2.0 : 1.25);
      estela.forEach((x, k) => { x.material.opacity = (mueve || ataca ? 0.7 : 0.5) * (1 - k / 6); x.position.x = Math.sin(t * 2.5 + k * 1.3) * (0.1 + k * 0.04); });
    };
    return sombras(g);
  },
  // Cangrejo de ruina: solo trae «Dance»: lento = reposo; rápido con vaivén lateral = mover; embestida de pinza = atacar.
  cangrejo() {
    const g = grp(), i = instanciar("cangrejo"); g.add(i.obj);
    const base = animadorClips(i, { quieto: { clip: "Dance", vel: 0.35 }, mover: { clip: "Dance", vel: 1.5 }, atacar: { clip: "Dance", vel: 2.2 } });
    g.userData.anim = (t, e) => { base(t, e); const a = e === "atacar" ? (t * 2.2) % 1 : 0;
      i.obj.position.set(e === "mover" ? Math.sin(t * 9) * 0.05 : 0, e === "atacar" ? Math.sin(a * Math.PI) * 0.18 : 0, e === "atacar" ? Math.sin(a * Math.PI) * 0.45 : 0);
      i.obj.rotation.x = e === "atacar" ? -Math.sin(a * Math.PI) * 0.3 : 0; };
    return sombras(g);
  },
  // Guardián de ruina: gólem del GLB en piedra gris verdosa con musgo y núcleo azul; usa sus clips.
  guardian() {
    const g = grp(), i = instanciar("guardian"); g.add(i.obj);
    const nucleos = []; let azul = null; i.modelo.traverse(o => { if (o.isMesh && o.material && /Emission/.test(o.material.name)) { o.material = o.material.clone(); o.material.userData.nucleo = true; nucleos.push(o.material); } });
    g.userData.anim = animadorClips(i, { quieto: { clip: "Idle" }, mover: { clip: "Walk" }, atacar: { clip: "Attack1" }, dano: { clip: "Defence1" }, reposo: { clip: "IdlePieces" } },
      // El núcleo cuenta la fase del ataque: azul en calma, naranja cada vez más vivo al preparar, blanco al golpear y casi apagado en el reposo.
      (t, e) => { const f = g.userData.fase, k = g.userData.faseK || 0; if (!azul && nucleos[0]) azul = nucleos[0].emissive.clone();
        nucleos.forEach(m => { if (f === "prep") { m.emissive.setRGB(1, 0.42 - k * 0.2, 0.08); m.emissiveIntensity = 1.6 + k * 2.4 + Math.sin(t * 22) * 0.4 * k; }
          else if (f === "golpe") { m.emissive.setRGB(1, 0.85, 0.6); m.emissiveIntensity = 4; }
          else if (f === "reposo") { m.emissive.copy(azul); m.emissiveIntensity = 0.12; }
          else { m.emissive.copy(azul); m.emissiveIntensity = e === "atacar" ? 2.6 + Math.sin(t * 14) * 0.6 : 1.3 + Math.sin(t * 2) * 0.25; } }); });
    return sombras(g);
  },
};

// Escarabajo de cristal (por código): caparazón de placas de cristal azul facetadas, cabeza pizarra con cuerno curvo y patas gruesas en ángulo.
function crearEscarabajo() {
  const g = grp(), c = grp(0, 0.5, 0); g.add(c);
  const PIZ = 0x6a7c98, PIZ_OSC = 0x4c5c78, AZ = [0x3f86d8, 0x62a8f0, 0x9fd4ff, 0x2f6ab8], cr = (k) => ({ emissive: 0x2f7fd0, emissiveIntensity: 0.25 + k * 0.2, roughness: 0.3 });
  c.add(M(jit(G.esf(0.6, 7, 4), 0.02, 70), PIZ, { s: [1, 0.4, 1.25], y: -0.06 }));                              // vientre gris azulado
  // caparazón: placas facetadas repartidas sobre una cúpula, en varios azules (la central más clara)
  const placa = (x, y, z, r, k, sem) => { const n = new THREE.Vector3(x, y * 1.6 + 0.2, z).normalize(), m = M(jit(G.ico(r, 0), r * 0.08, sem), AZ[k], { x, y, z, s: [1, 0.5, 1], o: cr(k), borde: 0.014 }); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); c.add(m); };
  placa(0, 0.38, -0.1, 0.34, 2, 1); placa(0, 0.33, 0.36, 0.26, 1, 2); placa(0, 0.3, -0.56, 0.27, 1, 3);
  for (const l of [-1, 1]) { placa(0.3 * l, 0.27, 0.14, 0.27, 0, 4 + l); placa(0.32 * l, 0.26, -0.33, 0.28, 1, 6 + l); placa(0.5 * l, 0.1, -0.1, 0.24, 3, 8 + l); placa(0.42 * l, 0.1, 0.4, 0.2, 3, 10 + l); placa(0.38 * l, 0.1, -0.66, 0.2, 0, 12 + l); }
  const cab = grp(0, 0.0, 0.86); c.add(cab);
  cab.add(M(jit(G.dod(0.27), 0.02, 73), PIZ, { s: [1.15, 0.85, 1.05] }));                                        // cabeza robusta
  cab.add(M(G.cono(0.09, 0.34, 5), PIZ_OSC, { y: 0.16, z: 0.26, rx: 0.7 })); cab.add(M(G.cono(0.06, 0.24, 5), PIZ_OSC, { y: 0.36, z: 0.38, rx: -0.2 })); // cuerno curvo en dos tramos
  for (const l of [-1, 1]) cab.add(M(G.esf(0.085, 6, 5), 0x9fe0ff, { x: 0.2 * l, y: 0.04, z: 0.17, borde: 0.01, o: { emissive: 0x58c0ff, emissiveIntensity: 1.3 } }));
  // patas gruesas de dos tramos en ángulo
  const P = [];
  for (let i = 0; i < 3; i++) for (const l of [-1, 1]) { const p = grp(0.5 * l, -0.12, -0.45 + i * 0.45); c.add(p);
    p.add(M(G.cil(0.09, 0.08, 0.4, 5), PIZ, { x: 0.15 * l, y: 0.06, rz: -1.2 * l })); p.add(M(G.cil(0.075, 0.04, 0.5, 5), PIZ, { x: 0.42 * l, y: -0.14, rz: 0.55 * l }));
    p.userData.fase = i * 1.7 + (l > 0 ? Math.PI : 0); P.push(p); }
  g.userData.anim = (t, e) => { const v = e === "mover" ? 1 : e === "atacar" ? 1.6 : 0; P.forEach(p => p.rotation.y = Math.sin(t * 11 + p.userData.fase) * 0.35 * Math.min(1, v));
    c.position.y = 0.5 + Math.sin(t * (v ? 11 : 2)) * (v ? 0.02 : 0.01); cab.rotation.x = e === "atacar" ? -0.5 + Math.sin(t * 9) * 0.5 : Math.sin(t * 1.5) * 0.06; c.position.z = e === "atacar" ? Math.max(0, Math.sin(t * 9)) * 0.3 : 0; };
  return sombras(g);
}
// Sombra del pantano (por código): columna de humo violeta que ondula sobre un charco turquesa, con jirones sueltos.
function crearSombra() {
  const g = grp(), c = grp(); g.add(c);
  const tono = (k) => new THREE.MeshStandardMaterial({ color: new THREE.Color(0x4a3a80).lerp(new THREE.Color(0x8a78c8), k), emissive: 0x2a1a58, emissiveIntensity: 0.5, flatShading: true, transparent: true, opacity: 0.92, roughness: 1 });
  const mats = [0.7, 0.45, 0.25, 0.1, 0].map(tono), piezas = [];
  g.add(M(G.cil(1.3, 1.4, 0.07, 8), 0x3d8d9b, { y: 0.035, borde: 0.02, o: { emissive: 0x1f6f7a, emissiveIntensity: 0.4 } }));          // charco
  g.add(M(new THREE.TorusGeometry(0.85, 0.035, 4, 12), 0x8fe0e0, { y: 0.08, rx: Math.PI / 2, borde: 0 })); g.add(M(new THREE.TorusGeometry(0.45, 0.03, 4, 10), 0x8fe0e0, { x: 0.2, y: 0.08, z: 0.1, rx: Math.PI / 2, borde: 0 })); // ondas
  // cuerpo: masas de humo apiladas que se estrechan y se curvan a un lado
  [[0, 0.35, 0.62, 0], [0.05, 0.8, 0.5, 1], [-0.08, 1.25, 0.46, 2], [-0.22, 1.7, 0.4, 3], [-0.12, 2.1, 0.3, 4], [0.1, 2.4, 0.2, 4]].forEach(([x, y, r, k], n) => { const m = M(jit(G.dod(r), r * 0.14, 80 + n), mats[k], { x, y, s: [1, 1.25, 0.85], borde: 0 }); c.add(m); piezas.push(m); });
  const lenguas = [[0.42, 1.5, 0.5], [-0.55, 1.2, -0.6], [0.3, 2.3, 0.4], [-0.45, 2.3, -0.3], [0.22, 2.75, 0.1]].map(([x, y, rz], n) => { const m = M(G.cono(0.13, 0.55, 4), mats[Math.min(4, 2 + n % 3)], { x, y, rz, borde: 0 }); c.add(m); return m; });   // lenguas
  const jirones = [[0.75, 2.0], [-0.8, 1.7], [0.6, 2.7], [-0.6, 2.75], [0.85, 1.2]].map(([x, y], n) => { const m = M(jit(G.dod(0.09 + (n % 2) * 0.03), 0.02, 90 + n), mats[3], { x, y, borde: 0 }); c.add(m); return m; });        // jirones sueltos
  const B = []; for (const l of [-1, 1]) { const b = grp(0.36 * l, 1.45, 0.1); c.add(b); b.add(M(jit(G.cil(0.06, 0.14, 0.8, 5), 0.03, 84 + l), mats[2], { y: -0.3, x: 0.14 * l, rz: 0.5 * l, borde: 0 })); B.push(b); }
  g.userData.anim = (t, e) => { const op = e === "quieto" ? 0.62 + Math.sin(t * 1.3) * 0.22 : 0.94; mats.forEach(m => m.opacity = op);
    piezas.forEach((m, n) => { m.position.x += (Math.sin(t * 1.6 + n * 0.9) * 0.05 * n - (m.userData.dx || 0)); m.userData.dx = Math.sin(t * 1.6 + n * 0.9) * 0.05 * n; });
    lenguas.forEach((m, n) => m.scale.y = 1 + Math.sin(t * 3 + n) * 0.25); jirones.forEach((m, n) => { m.position.y += Math.sin(t * 2 + n * 2) * 0.002; m.rotation.y = t + n; });
    B[0].rotation.x = e === "atacar" ? -1.5 + Math.sin(t * 10) * 0.7 : Math.sin(t * 2) * 0.2; B[1].rotation.x = e === "atacar" ? -1.5 + Math.cos(t * 10) * 0.7 : -Math.sin(t * 2) * 0.2; c.rotation.x = e === "mover" ? 0.16 : 0; };
  return g;
}
// Acechador de raíces (por código): criatura delgada y encorvada de madera clara, brazos largos con garras, patas de raíz y ramas en la cabeza.
function crearAcechador() {
  const g = grp(), c = grp(0, 0.95, 0); g.add(c);
  const MAD = 0xb09a78, MAD_OSC = 0x8a7458, MAD_CL = 0xc8b490;
  const rama = (r1, r2, l, col, o) => M(jit(G.cil(r1, r2, l, 5), Math.min(r1, r2) * 0.5, Math.round(l * 97 + r2 * 300)), col, o);
  c.scale.set(1.7, 1, 1.5); // más corpulento, sin perder la silueta encorvada
  const torso = grp(0, 0, 0); torso.rotation.x = 0.55; c.add(torso);                                    // tronco inclinado hacia delante
  torso.add(rama(0.16, 0.22, 0.9, MAD, { y: 0.45 })); torso.add(rama(0.2, 0.15, 0.4, MAD_OSC, { y: 0.98 }));
  for (let i = 0; i < 4; i++) torso.add(M(G.caja(0.05, 0.22, 0.05), MAD_CL, { x: (i % 2 ? 1 : -1) * 0.1, y: 0.3 + i * 0.18, z: 0.17, rz: 0.3 * (i % 2 ? 1 : -1), borde: 0 })); // vetas
  const cab = grp(0, 1.25, 0.08); cab.rotation.x = -0.35; torso.add(cab);
  cab.add(M(jit(G.dod(0.24), 0.04, 61), MAD, { s: [0.9, 1.15, 0.95] })); cab.add(M(G.cono(0.1, 0.3, 4), MAD_OSC, { y: -0.2, z: 0.1, rx: Math.PI }));      // cara alargada
  for (const l of [-1, 1]) { cab.add(M(G.esf(0.035, 5, 4), 0x1a1410, { x: 0.09 * l, y: 0.03, z: 0.2, borde: 0 }));
    cab.add(rama(0.03, 0.07, 0.55, MAD_OSC, { x: 0.16 * l, y: 0.42, rz: -0.5 * l })); cab.add(rama(0.02, 0.045, 0.4, MAD, { x: 0.36 * l, y: 0.62, rz: -1.1 * l })); cab.add(rama(0.02, 0.04, 0.3, MAD, { x: 0.18 * l, y: 0.72, rz: 0.2 * l })); } // ramas-cuerno
  const B = [];
  for (const l of [-1, 1]) { const b = grp(0.28 * l, 0.95, 0.02); b.rotation.x = -0.75; torso.add(b); B.push(b);                 // brazos largos que cuelgan
    b.add(rama(0.085, 0.065, 0.75, MAD, { y: -0.36, rz: 0.12 * l })); const ante = grp(0.09 * l, -0.72, 0); ante.rotation.x = -0.5; b.add(ante);
    ante.add(rama(0.06, 0.05, 0.7, MAD_OSC, { y: -0.34 })); for (let k = -1; k <= 1; k++) ante.add(M(G.cono(0.03, 0.34, 4), MAD_CL, { x: k * 0.06, y: -0.82, z: 0.05, rx: Math.PI - 0.25, rz: k * 0.25, borde: 0.01 })); } // garras
  const P = [];
  for (const l of [-1, 1]) { const p = grp(0.16 * l, 0.02, -0.1); c.add(p); P.push(p);                                               // patas de raíz
    p.add(rama(0.1, 0.075, 0.55, MAD_OSC, { y: -0.26, rx: -0.5 })); p.add(rama(0.07, 0.05, 0.55, MAD, { y: -0.66, z: -0.04, rx: 0.5 }));
    for (let k = -1; k <= 1; k++) p.add(M(G.cono(0.04, 0.34, 4), MAD_OSC, { x: k * 0.1, y: -0.9, z: 0.2, rx: 1.45, rz: -k * 0.4, borde: 0.01 })); }
  g.userData.anim = (t, e) => { const v = e === "mover" ? 1 : 0, a = e === "atacar";
    P[0].rotation.x = Math.sin(t * 9) * 0.5 * v; P[1].rotation.x = -Math.sin(t * 9) * 0.5 * v;
    B[0].rotation.x = a ? -1.9 + Math.sin(t * 11) * 0.6 : -0.75 + Math.sin(t * (v ? 9 : 1.4)) * (v ? 0.35 : 0.06); B[1].rotation.x = a ? -1.9 + Math.cos(t * 11) * 0.6 : -0.75 - Math.sin(t * (v ? 9 : 1.4)) * (v ? 0.35 : 0.06);
    torso.rotation.x = 0.55 + (a ? 0.2 : 0) + Math.sin(t * 1.4) * 0.03; c.position.y = 0.95 + Math.abs(Math.sin(t * 9)) * 0.04 * v; };
  return sombras(g);
}

// ---- piezas de ruina por código (para lugares)
const bloque = (w, h, d, c, o) => M(jit(G.caja(w, h, d), Math.min(w, h, d) * 0.06, Math.round(w * 37 + h * 11 + d * 5)), c, { borde: 0.03, ...o });
function columnaRuina(alto, r = 0.34, rota = false) {
  const g = grp(); g.add(bloque(r * 2.9, 0.28, r * 2.9, RUINA_OSC, { y: 0.14 }));
  g.add(M(G.cil(r * 0.9, r, alto, 8), RUINA, { y: 0.28 + alto / 2, borde: 0.03 }));
  if (!rota) g.add(bloque(r * 2.7, 0.26, r * 2.7, RUINA_CLARA, { y: 0.41 + alto })); else g.add(M(jit(G.dod(r * 0.8), 0.08, 5), MUSGO2, { y: 0.3 + alto, s: [1, 0.35, 1], borde: 0 }));
  return g;
}
const musgo = (g, x, y, z, w, d, sem) => g.add(M(jit(G.caja(w, 0.07, d), 0.03, sem), MUSGO2, { x, y, z, borde: 0 }));

// Lugar de interés. tipo: ruina | santuario | campamento | cueva. Origen en el suelo. userData: anim(t, activo), altar (ruina), radio.
export function crearLugar(tipo, bioma = "bosque") {
  const g = grp(); let luces = [];
  const luz = (geo, color, o) => { const m = M(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1, flatShading: true }), { borde: 0, ...o }); luces.push(m); return m; };
  const roca = (r, col, o, sem) => M(jit(G.dod(r), r * 0.14, sem), col, { borde: 0.035, ...o });
  if (tipo === "ruina") {
    // Templo: plataforma con escalones al frente, cuatro columnas con capitel, arquitrabe y frontón triangular roto; altar bajo detrás
    g.add(bloque(8.6, 0.35, 5.6, RUINA_OSC, { y: 0.175 })); g.add(bloque(7.8, 0.35, 4.8, RUINA, { y: 0.52 }));
    g.add(bloque(3.0, 0.2, 1.0, RUINA_CLARA, { y: 0.1, z: 3.2 })); g.add(bloque(2.6, 0.2, 0.8, RUINA, { y: 0.3, z: 2.9 }));       // escalones
    [-3, -1, 1, 3].forEach((x, k) => { const c = columnaRuina(k === 3 ? 2.3 : 3.2, 0.34, k === 3); c.position.set(x, 0.7, 1.5); g.add(c); });
    g.add(bloque(5.4, 0.45, 1.0, RUINA_CLARA, { x: -0.95, y: 4.65, z: 1.5 }));
    const fr = new THREE.BufferGeometry(); fr.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-2.7, 0, 0.45, 1.6, 0, 0.45, -0.6, 1.25, 0.45, 1.6, 0, -0.45, -2.7, 0, -0.45, -0.6, 1.25, -0.45, -2.7, 0, -0.45, -2.7, 0, 0.45, -0.6, 1.25, 0.45, -2.7, 0, -0.45, -0.6, 1.25, 0.45, -0.6, 1.25, -0.45, 1.6, 0, 0.45, 1.6, 0, -0.45, -0.6, 1.25, -0.45, 1.6, 0, 0.45, -0.6, 1.25, -0.45, -0.6, 1.25, 0.45]), 3)); fr.computeVertexNormals();
    g.add(M(fr, RUINA, { x: -0.95, y: 4.88, z: 1.5, borde: 0 }));                                                                    // frontón (roto por la derecha)
    g.add(bloque(1.3, 0.5, 0.9, RUINA_OSC, { x: 3.6, y: 0.95, z: 2.4, ry: 0.5, rz: 0.25 })); g.add(M(G.cil(0.3, 0.3, 1.1, 8), RUINA, { x: 2.3, y: 1.0, z: 0.2, rz: Math.PI / 2, ry: 0.4, borde: 0.03 })); // trozos caídos
    for (const x of [-3, 3]) { const c = columnaRuina(x < 0 ? 3.2 : 1.4, 0.3, x > 0); c.position.set(x, 0.7, -1.6); g.add(c); }
    g.add(bloque(1.6, 0.45, 1.6, RUINA_OSC, { y: 0.92, z: -1.0 })); g.add(bloque(1.1, 0.4, 1.1, RUINA_CLARA, { y: 1.33, z: -1.0 }));  // altar
    musgo(g, -2.2, 4.92, 1.5, 1.8, 0.9, 1); musgo(g, 1.2, 0.73, 0.3, 1.8, 1.2, 2); musgo(g, -3.2, 0.73, -0.4, 1.2, 1.0, 3);
    g.userData.altar = new THREE.Vector3(0, 2.5, -1.0); g.userData.radio = 6;
  } else if (tipo === "santuario") {
    // Edificio redondo de sillería con cúpula y puerta en arco, con un farol turquesa dentro
    g.add(M(G.cil(2.25, 2.4, 0.3, 10), RUINA_OSC, { y: 0.15, borde: 0.03 }));
    const hilada = (r, y, h, col, n) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (y * 3 % 1); if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.42 && y < 2.2) continue; // hueco de la puerta (mira a +Z)
        g.add(M(jit(G.caja(r * 2 * Math.PI / n * 0.98, h, 0.5), 0.02, Math.round(y * 31 + i)), i % 3 ? col : RUINA_CLARA, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: Math.PI / 2 - a, borde: 0 })); } };
    for (let k = 0; k < 5; k++) hilada(1.85, 0.55 + k * 0.5, 0.5, k % 2 ? RUINA : RUINA_OSC, 12);
    hilada(1.7, 3.0, 0.45, RUINA, 11); hilada(1.42, 3.4, 0.4, RUINA_OSC, 9); hilada(1.02, 3.75, 0.36, RUINA, 7);                      // cúpula por hiladas
    g.add(M(jit(G.esf(0.75, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0.02, 91), RUINA_CLARA, { y: 3.85, s: [1, 0.6, 1], borde: 0 }));
    g.add(M(G.cil(1.6, 1.6, 2.4, 10), 0x121820, { y: 1.5, borde: 0, sombra: false }));                                               // interior oscuro
    for (const l of [-1, 1]) g.add(bloque(0.3, 2.1, 0.6, RUINA_CLARA, { x: 0.82 * l, y: 1.35, z: 1.78 }));                            // jambas
    g.add(bloque(2.0, 0.4, 0.6, RUINA_CLARA, { y: 2.55, z: 1.78 }));
    g.add(M(G.cil(0.05, 0.05, 0.5, 5), 0x3a4048, { y: 2.1, z: 1.5, borde: 0 })); g.add(luz(G.cil(0.16, 0.2, 0.36, 6), TURQ, { y: 1.72, z: 1.5 }));
    const h = halo(0x7ffff0, 2.6); h.position.set(0, 1.7, 1.7); g.add(h); luces.push(h);
    musgo(g, 0.6, 4.25, 0.3, 0.9, 0.7, 5); musgo(g, -1.6, 3.2, 0.9, 0.9, 0.6, 6); musgo(g, 1.9, 0.33, 1.2, 0.9, 0.7, 7);
    g.userData.radio = 3;
  } else if (tipo === "campamento") {
    // Campamento abandonado: tienda gris hecha jirones, con vientos y estacas, y la hoguera fría al lado
    const LONA = bioma === "desierto" ? 0xb8a888 : 0x8c9890, LONA_OSC = bioma === "desierto" ? 0x958872 : 0x707c76, PALO = 0x4a4038;
    const tienda = grp(-0.8, 0, -0.3); g.add(tienda);
    const pano = (v, col) => { const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3)); ge.computeVertexNormals(); tienda.add(M(ge, mat(col, { side: THREE.DoubleSide }), { borde: 0 })); };
    // cumbrera a 2,3 m entre dos palos; paños triangulares con huecos (rasgados)
    pano([-2.2, 0, 1.9, 0, 2.3, 1.9, -2.2, 0, 0.5, 0, 2.3, 1.9, 0, 2.3, 0.6, -2.2, 0, 0.5], LONA); pano([-2.2, 0, -0.3, 0, 2.3, -0.2, -2.2, 0, -1.9, 0, 2.3, -0.2, 0, 2.3, -1.9, -2.2, 0, -1.9], LONA_OSC);
    pano([0, 2.3, 0.6, 0, 2.3, -0.2, -1.0, 1.25, 0.2], LONA_OSC);
    pano([2.2, 0, 1.9, 2.2, 0, 0.3, 0, 2.3, 1.9, 0, 2.3, 1.9, 2.2, 0, 0.3, 0, 2.3, 0.9], LONA_OSC); pano([2.2, 0, -0.8, 2.2, 0, -1.9, 0, 2.3, -1.9, 0, 2.3, -0.6, 2.2, 0, -0.8, 0, 2.3, -1.9], LONA);
    pano([0, 2.3, 0.9, 1.2, 1.05, 0.5, 0.3, 1.5, 0.1], LONA);                                                                        // jirón colgando
    for (const z of [1.9, -1.9]) tienda.add(M(G.cil(0.06, 0.07, 2.6, 5), PALO, { y: 1.3, z, rz: z > 0 ? 0 : 0.08, borde: 0.02 }));
    for (const [x, z] of [[-3.2, 2.6], [3.2, 2.6], [-3.2, -2.6], [3.2, -2.6]]) { const l = Math.hypot(x, 2.3, z - Math.sign(z) * 1.9), m = M(G.cil(0.015, 0.015, l, 4), PALO, { x: x / 2, y: 1.15, z: (z + Math.sign(z) * 1.9) / 2, borde: 0 }); m.lookAt(new THREE.Vector3(0, 2.3, Math.sign(z) * 1.9).sub(new THREE.Vector3(x, 0, z)).add(m.position)); m.rotateX(Math.PI / 2); tienda.add(m); tienda.add(M(G.cono(0.05, 0.3, 4), PALO, { x, y: 0.12, z, rz: -x * 0.1, borde: 0 })); }
    for (let i = 0; i < 8; i++) g.add(M(jit(G.dod(0.22), 0.04, 20 + i), 0x6c7478, { x: 2.6 + Math.cos(i * 0.8) * 0.7, y: 0.13, z: 1.2 + Math.sin(i * 0.8) * 0.7, borde: 0.02 }));
    g.add(M(G.cil(0.09, 0.09, 1.0, 5), 0x2c2622, { x: 2.6, y: 0.16, z: 1.2, rz: Math.PI / 2, ry: 0.6, borde: 0 })); g.add(M(G.cil(0.09, 0.09, 1.0, 5), 0x3a322c, { x: 2.6, y: 0.22, z: 1.2, rz: Math.PI / 2, ry: -0.7, borde: 0 }));
    g.add(M(jit(G.dod(0.3), 0.05, 29), 0x24201c, { x: 2.6, y: 0.1, z: 1.2, s: [1, 0.35, 1], borde: 0 }));
    g.userData.figura = new THREE.Vector3(3.6, 0, -0.6); g.userData.radio = 5;
  } else { // cueva: montículo alto y escalonado de roca gris azulada con una boca en arco y piedras sueltas
    const ROCA = bioma === "desierto" ? 0xc0a070 : 0x9aa6ac, ROCA_OSC = bioma === "desierto" ? 0x9a7c54 : 0x7a868e, ROCA_CL = bioma === "desierto" ? 0xd4b888 : 0xb4bec2;
    g.add(roca(3.0, ROCA_OSC, { y: 1.6, z: -2.6, s: [1.6, 0.9, 1.0] }, 31)); g.add(roca(2.6, ROCA, { x: -0.4, y: 3.2, z: -2.2, s: [1.3, 0.9, 1.0] }, 32)); g.add(roca(1.7, ROCA_CL, { x: 0.3, y: 4.7, z: -2.0, s: [1.2, 0.8, 1] }, 33));
    g.add(roca(2.0, ROCA, { x: -3.0, y: 1.3, z: -0.4, s: [0.9, 1.25, 1.1] }, 34)); g.add(roca(2.1, ROCA_OSC, { x: 3.0, y: 1.4, z: -0.4, s: [0.9, 1.3, 1.1] }, 35));
    g.add(roca(1.5, ROCA_CL, { x: -1.7, y: 3.3, z: -0.3, s: [1.2, 0.7, 1] }, 36)); g.add(roca(1.5, ROCA, { x: 1.7, y: 3.4, z: -0.3, s: [1.2, 0.7, 1] }, 37)); g.add(roca(1.2, ROCA_CL, { y: 3.9, z: 0.0, s: [1.5, 0.6, 1] }, 38)); // dintel
    g.add(M(G.esf(2.0, 9, 7), 0x0e131a, { y: 1.1, z: -0.5, s: [0.95, 1.3, 0.8], borde: 0, sombra: false }));                          // boca en arco
    for (const [x, z, r] of [[-2.6, 2.0, 0.5], [2.4, 2.3, 0.4], [1.2, 2.9, 0.28], [-1.3, 3.0, 0.33], [3.6, 1.2, 0.3]]) g.add(roca(r, ROCA_OSC, { x, y: r * 0.6, z }, Math.round(x * 10 + 50)));
    musgo(g, -0.2, 5.25, -2.0, 1.4, 1.0, 7); musgo(g, -3.0, 2.75, -0.3, 1.0, 0.8, 8);
    g.userData.radio = 5;
  }
  g.userData.anim = (t, activo) => luces.forEach((m, k) => { const v = (activo ? 1.7 : 0.8) + Math.sin(t * 2 + k) * 0.3; if (m.isSprite) m.material.opacity = Math.min(1, v * 0.45); else m.material.emissiveIntensity = v; });
  return sombras(g);
}

// Objeto suelto. tipo: reliquia | gema-luz | cristal. Origen en su centro (reliquia, gema) o en el suelo (cristal). userData.anim(t).
export function crearObjeto(tipo) {
  const g = grp(), i = instanciar(tipo);
  if (i) {
    g.add(i.obj);
    if (tipo === "reliquia") { const h = halo(0x7fd0ff, 1.1); g.add(h); g.userData.anim = (t) => { i.obj.rotation.y = t * 0.6; i.obj.position.y = Math.sin(t * 1.4) * 0.08; h.material.opacity = 0.5 + Math.sin(t * 2) * 0.15; }; }
    else if (tipo === "gema-luz") { const h = halo(0xffe080, 0.5); g.add(h); g.userData.anim = (t) => { i.obj.rotation.y = t * 1.2; i.obj.position.y = Math.sin(t * 2) * 0.03; h.material.opacity = 0.6 + Math.sin(t * 5) * 0.2; }; }
    else g.userData.anim = () => {};
    return sombras(g);
  }
  const m = tipo === "reliquia" ? M(G.ico(0.35), 0x7ab8e0, { o: { emissive: 0x3d8dd0, emissiveIntensity: 0.8 } }) : tipo === "gema-luz" ? M(new THREE.OctahedronGeometry(0.16), 0xf2d060, { o: { emissive: 0xf2c040, emissiveIntensity: 1.2 } }) : M(G.cono(0.35, 1.2, 5), CRIS_AZ, { y: 0.6, o: { emissive: 0x4fa0d0, emissiveIntensity: 0.6 } });
  g.add(m); g.userData.anim = (t) => { if (tipo !== "cristal") { m.rotation.y = t * 0.8; m.position.y = Math.sin(t * 1.6) * 0.06; } };
  return g;
}

// Figura de facción, quieta. tipo: cartografo | monje | morador. Origen en los pies. userData.anim(t).
export function crearFigura(tipo) {
  const i = (tipo === "cartografo" || tipo === "monje") ? instanciar(tipo) : null;
  if (i) { const g = grp(); g.add(i.obj); g.userData.anim = (t) => { i.obj.scale.y = 1 + Math.sin(t * 1.6) * 0.008; i.obj.rotation.y = Math.sin(t * 0.5) * 0.06; }; return sombras(g); }
  // Morador del pantano (y reserva de las otras dos): humano por código con capa y capucha de su facción
  const col = tipo === "cartografo" ? 0xb89a60 : tipo === "monje" ? 0x6a7c90 : 0x4f6e44;
  const g = crearHumano({ ...ASPECTO_HEROE, mochila_grande: false, capucha: col, tunica: tipo === "cartografo" ? null : col, camisa: 0x9aa890, chaleco: 0x4a5a40, chalecoOsc: 0x3a4a34, pantalon: 0x4a4a3c, botas: 0x4a3a2c, pelo: 0x3a3a30, peloClaro: 0x4a4a3c, pelo_estilo: "corto", piel: 0xd8c0a0, escala: 0.95 });
  if (tipo === "morador") { const R = g.userData.rig, CORT = 0x5a4a38, MG = [0x4f7a3a, 0x6f9a4a, 0x3f642e];
    R.cabeza.add(M(G.esf(0.17, 7, 5), 0x141a12, { y: 0.14, z: 0.08, s: [1, 1.1, 0.8], borde: 0 }));                              // rostro en sombra bajo la capucha
    for (const l of [-1, 1]) { R.cabeza.add(M(G.esf(0.022, 5, 4), 0xcfe8a0, { x: 0.06 * l, y: 0.17, z: 0.21, borde: 0, o: { emissive: 0xbfe080, emissiveIntensity: 1.5 } }));
      R.cabeza.add(M(G.cil(0.02, 0.05, 0.5, 5), CORT, { x: 0.17 * l, y: 0.55, z: -0.05, rz: -0.45 * l })); R.cabeza.add(M(G.cil(0.015, 0.035, 0.34, 5), CORT, { x: 0.33 * l, y: 0.7, z: -0.05, rz: -1.1 * l })); R.cabeza.add(M(G.cil(0.012, 0.03, 0.26, 5), CORT, { x: 0.14 * l, y: 0.84, z: -0.03, rz: 0.3 * l })); } // ramas
    // capa de musgo desgarrada: jirones que cuelgan de los hombros y del bajo
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, y = 0.5 - (k % 3) * 0.2; R.torso.add(M(G.cono(0.11 + (k % 2) * 0.04, 0.5 + (k % 3) * 0.14, 4), MG[k % 3], { x: Math.cos(a) * (0.3 + (k % 3) * 0.04), y, z: Math.sin(a) * 0.27 - 0.02, rx: Math.PI, rz: Math.cos(a) * 0.2, borde: 0.012 })); }
    for (const l of [-1, 1]) R.torso.add(M(jit(G.dod(0.19), 0.04, 55 + l), MG[1], { x: 0.3 * l, y: 0.56, s: [1.1, 0.7, 1.1] }));
    R.torso.add(M(G.caja(0.07, 0.6, 0.03), CORT, { x: 0.1, y: 0.3, z: 0.2, rz: 0.5, borde: 0 })); R.torso.add(M(G.caja(0.07, 0.6, 0.03), CORT, { x: -0.1, y: 0.3, z: 0.2, rz: -0.5, borde: 0 })); // correas
    // farol hexagonal en la mano derecha, sostenido en alto
    const f = grp(0, -0.12, 0.02); R.manoD.add(f); f.add(M(G.cil(0.012, 0.012, 0.16, 4), 0x2c2c26, { y: -0.06, borde: 0 })); f.add(M(G.cono(0.11, 0.09, 6), 0x2c2c26, { y: -0.16 }));
    f.add(M(G.cil(0.085, 0.07, 0.2, 6), 0xfff0b0, { y: -0.3, o: { emissive: 0xffd060, emissiveIntensity: 2.2 } })); f.add(M(G.cil(0.09, 0.09, 0.03, 6), 0x2c2c26, { y: -0.41, borde: 0 }));
    const hl = halo(0xffe090, 0.6); hl.position.y = -0.3; f.add(hl);
    g.userData.anim = (t) => { animarHumano(g, "reposo", t); R.brazoD.rotation.set(-1.25, 0, 0.25); R.codoD.rotation.x = -0.5; f.rotation.x = 1.6 + Math.sin(t * 1.5) * 0.05; hl.material.opacity = 0.7 + Math.sin(t * 3) * 0.15; };
    return g; }
  g.userData.anim = (t) => animarHumano(g, "reposo", t);
  return g;
}

// Carga los modelos GLB subidos antes de empezar a jugar. onProgreso(0..1). Nunca rechaza: lo que falle se queda en procedural.
// El escarabajo no se carga: su GLB trae animaciones de un videojuego comercial y no tiene licencia (se hace por código).
export function precargarModelos(onProgreso) { return precargarGLB(onProgreso, ["explorador", "fatuo", "cangrejo", "guardian", "monje", "reliquia", "gema-luz", "arco", "columna", "cristal", "cartografo"]); }
