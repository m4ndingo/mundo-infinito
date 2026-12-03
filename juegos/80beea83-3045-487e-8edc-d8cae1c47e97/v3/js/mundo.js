// Mundo infinito por trozos (chunks) con ruido determinista, 4 biomas y lugares de interés (uno por celda de 256 m).
import * as THREE from "/juegos/_vendor/three.module.min.js";
import { deco, rng, crearLugar, crearObjeto, crearFigura } from "./modelos.js";
import { mergeGeometries } from "/juegos/_vendor/BufferGeometryUtils.js";
import { matCharcaAgua, matCharcaHelada } from "./shaders/agua.js";

export const TAM = 64, SEG = 22, CELDA = 256;
export const BIOMAS = {
  bosque: { nombre: "Bosques Bioluminiscentes", color: "#2f5a3c" },
  desierto: { nombre: "Desierto de Cristal Dorado", color: "#e9cd9b" },
  pantano: { nombre: "Pantanos Verdes", color: "#6b7a3e" },
  mar: { nombre: "Mar Nebuloso", color: "#84a4aa" },
};

export function hash(x, z, s = 0) {
  let h = (x * 374761393 + z * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, z, s = 0, oct = 4) {
  let t = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { t += vnoise(x * f, z * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2.03; }
  return t / n;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Clima → bioma (sin la altura final)
const sat = (x) => Math.min(1, Math.max(0, x));
function biomaBase(x, z) {
  const d = Math.hypot(x, z);
  let cont = fbm(x * 0.0016, z * 0.0016, 1, 4) + 0.12 + 0.3 * Math.exp(-(d * d) / (160 * 160));
  const temp = fbm(x * 0.0022 + 50, z * 0.0022, 2, 3), hum = fbm(x * 0.0022, z * 0.0022 - 80, 3, 3);
  const cerca = sstep(260, 140, d);
  const wD = sstep(0.02, 0.2, temp) * sstep(0.25, 0.0, hum) * (1 - cerca);
  const wP = sstep(0.08, 0.26, hum) * (1 - wD) * (1 - cerca);
  const wM = sstep(-0.02, -0.18, cont);
  let bioma = "bosque";
  if (wM > 0.5) bioma = "mar"; else if (wD > 0.5) bioma = "desierto"; else if (wP > 0.5) bioma = "pantano";
  return { cont, wD, wP, wM, bioma };
}
// ------------------------------------------------------------ RELIEVE (v2)
// Cordilleras de crestas, cañones, mesetas con cantil en el desierto, simas con rampa y farallones en el mar.
const SIMA = 420;
const cacheSimas = new Map();
function simaDe(a, b) {
  const k = a + "," + b; if (cacheSimas.has(k)) return cacheSimas.get(k);
  let S = null;
  if (hash(a, b, 71) < 0.38) { const x = (a + 0.25 + hash(a, b, 72) * 0.5) * SIMA, z = (b + 0.25 + hash(a, b, 73) * 0.5) * SIMA;
    if (Math.hypot(x, z) > 240) S = { x, z, R: 12 + hash(a, b, 74) * 8, rampa: hash(a, b, 75) * 6.283 }; }
  cacheSimas.set(k, S); return S;
}
function factorSima(x, z) {
  const S = simaDe(Math.floor(x / SIMA), Math.floor(z / SIMA)); if (!S) return 0;
  const dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz); if (d > S.R + 46) return 0;
  let da = Math.atan2(dz, dx) - S.rampa; da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
  const w = 5 + 39 * sstep(0.75, 0.3, da); // una rampa andable por un lado; el resto, pared
  return sstep(S.R + w, S.R, d);
}
function factorCanon(x, z) { return sstep(0.05, 0.022, Math.abs(fbm(x * 0.003 + 200, z * 0.003 + 77, 24, 3))); }
let talla = 0; // metros que cañones y simas han rebajado el último punto calculado
function relieve(x, z, b = biomaBase(x, z)) {
  const d = Math.hypot(x, z), lejos = sstep(100, 280, d), tierra = (1 - b.wP) * (1 - b.wM);
  let h = b.cont * 22 + fbm(x * 0.02, z * 0.02, 4, 3) * 3.5;
  h += Math.max(0, fbm(x * 0.006, z * 0.006, 5, 4) - 0.2) * 32 * tierra + lejos * tierra * sstep(0.02, 0.3, b.cont) * 13; // tierra adentro, altiplano: da fondo a cañones y simas
  // Cordilleras: líneas de cresta donde el ruido cruza el cero
  const cr = Math.pow(sat(1 - Math.abs(fbm(x * 0.0032, z * 0.0032, 21, 4)) * 2.3), 2.2), zona = sstep(-0.05, 0.3, fbm(x * 0.0011 + 30, z * 0.0011 - 12, 22, 2));
  if (cr > 0.001 && zona > 0) h += cr * zona * (82 + fbm(x * 0.01, z * 0.01, 26, 2) * 28 + fbm(x * 0.045, z * 0.045, 27, 2) * 7) * tierra * lejos * (1 - b.wD * 0.5);
  // Desierto: mesetas aterrazadas con cantil y dunas con arista
  if (b.wD > 0.01) {
    const wd = sstep(0.4, 0.6, b.wD);
    h += wd * (7 + fbm(x * 0.005, z * 0.005, 23, 3) * 30) + b.wD * (1 - Math.abs(Math.sin(x * 0.07 + Math.sin(z * 0.03) * 2))) * 2.2;
    if (wd > 0 && h > 2) { const S = 14, f = h / S, fl = Math.floor(f); h += ((fl + sstep(0.9, 0.99, f - fl)) * S - h) * wd; }
  }
  // Pantano hondo y encharcado, con islotes
  if (h > 0) h = h + (0.32 + fbm(x * 0.05, z * 0.05, 6, 2) * 0.7 + Math.max(0, fbm(x * 0.02, z * 0.02, 28, 2) - 0.3) * 9 - h) * b.wP * 0.9;
  // Mar: farallones
  if (b.wM > 0.3) h += b.wM * Math.max(0, fbm(x * 0.028, z * 0.028, 25, 2) - 0.4) * 110;
  // Cañones y simas (nunca por debajo del nivel del mar)
  if (h > 6 && lejos > 0 && tierra > 0.2) {
    const h1 = h;
    const kc = factorCanon(x, z); if (kc > 0) h -= kc * sstep(6, 14, h) * Math.min(30, h - 3) * lejos * sat(tierra * 1.5);
    const ks = factorSima(x, z); if (ks > 0) h -= ks * Math.min(34, h - 2) * sat(tierra * 1.5);
    talla = h1 - h;
  } else talla = 0;
  return h;
}
// 0..1: cuánto de hundido está un punto en un cañón o una sima (bruma del fondo)
export function profundidad(x, z) {
  if (Math.hypot(x, z) < 100 || (factorCanon(x, z) === 0 && factorSima(x, z) === 0)) return 0;
  relieve(x, z); return sat(talla / 20);
}

// ------------------------------------------------------------ AGUA, SENDAS Y FERTILIDAD (v2)
// Charcas y lagunas: una celda de 120 m puede tener una, en un punto llano. Sendas: de cada charca al lugar de interés y a las charcas vecinas.
const CH = 120;
const cacheCharcas = new Map(), cacheSendas = new Map();
export function charcaDe(a, b) {
  const k = a + "," + b; if (cacheCharcas.has(k)) return cacheCharcas.get(k);
  let C = null;
  const x = (a + 0.42 + hash(a, b, 81) * 0.16) * CH, z = (b + 0.42 + hash(a, b, 82) * 0.16) * CH, bb = biomaBase(x, z);
  const prob = bb.wD > 0.5 ? 0.22 : 0.62;
  if (hash(a, b, 83) < prob && bb.wM < 0.3 && bb.wP < 0.4 && Math.hypot(x, z) > 45) {
    const h0 = relieve(x, z, bb), q = hash(a, b, 84), R = q < 0.18 ? 17 + q * 35 : 7 + q * 9;
    const llano = Math.abs(relieve(x + R, z) - h0) < 2.6 && Math.abs(relieve(x - R, z) - h0) < 2.6 && Math.abs(relieve(x, z + R) - h0) < 2.6 && Math.abs(relieve(x, z - R) - h0) < 2.6;
    const L = lugarDeCelda(Math.floor(x / CELDA), Math.floor(z / CELDA));
    if (h0 > 2.2 && h0 < 48 && llano && !(L && Math.hypot(x - L.x, z - L.z) < 2 * R + 24)) C = { id: "C" + k, a, b, x, z, R, h0, nivel: h0 - 0.5, edad: hash(a, b, 85) * 10, bioma: bb.bioma };
  }
  cacheCharcas.set(k, C); return C;
}
function sendasDe(a, b) {
  const k = a + "," + b; if (cacheSendas.has(k)) return cacheSendas.get(k);
  const C = charcaDe(a, b), r = [];
  if (C) {
    const seg = (x2, z2, max) => { const len = Math.hypot(x2 - C.x, z2 - C.z); if (len > 20 && len < max) r.push({ x1: C.x, z1: C.z, x2, z2, len, fase: hash(a, b, 86 + r.length) * 6, id: k + ":" + r.length }); };
    const L = lugarDeCelda(Math.floor(C.x / CELDA), Math.floor(C.z / CELDA)); if (L) seg(L.x, L.z, 230);
    const c1 = charcaDe(a + 1, b); if (c1) seg(c1.x, c1.z, 190); const c2 = charcaDe(a, b + 1); if (c2) seg(c2.x, c2.z, 190);
  }
  cacheSendas.set(k, r); return r;
}
// Charcas y sendas que pueden tocar un rectángulo (con margen)
export function aguaYSendas(x0, z0, x1, z1) {
  const charcas = [], segs = [];
  for (let b = Math.floor((z0 - 70) / CH); b <= Math.floor((z1 + 70) / CH); b++) for (let a = Math.floor((x0 - 70) / CH); a <= Math.floor((x1 + 70) / CH); a++) { const C = charcaDe(a, b); if (C) charcas.push(C); }
  for (let b = Math.floor((z0 - 240) / CH); b <= Math.floor((z1 + 240) / CH); b++) for (let a = Math.floor((x0 - 240) / CH); a <= Math.floor((x1 + 240) / CH); a++)
    for (const s of sendasDe(a, b)) if (Math.max(s.x1, s.x2) > x0 - 10 && Math.min(s.x1, s.x2) < x1 + 10 && Math.max(s.z1, s.z2) > z0 - 10 && Math.min(s.z1, s.z2) < z1 + 10) segs.push(s);
  return { charcas, segs };
}
// Punto de una senda (t de 0 a 1): recta con un vaivén lateral que se anula en los extremos
export function puntoSenda(s, t) {
  const o = Math.sin(t * s.len * 0.05 + s.fase) * 6 * Math.sin(Math.PI * t), nx = -(s.z2 - s.z1) / s.len, nz = (s.x2 - s.x1) / s.len;
  return [s.x1 + (s.x2 - s.x1) * t + nx * o, s.z1 + (s.z2 - s.z1) * t + nz * o];
}
function distSenda(x, z, segs) {
  let m = 99;
  for (const s of segs) { const ux = (s.x2 - s.x1) / s.len, uz = (s.z2 - s.z1) / s.len, t = ((x - s.x1) * ux + (z - s.z1) * uz) / s.len; if (t < 0 || t > 1) continue;
    const lat = -(x - s.x1) * uz + (z - s.z1) * ux, o = Math.sin(t * s.len * 0.05 + s.fase) * 6 * Math.sin(Math.PI * t), d = Math.abs(lat - o); if (d < m) m = d; }
  return m;
}
const FERT_BASE = { bosque: 0.45, pantano: 0.4, desierto: 0.03, mar: 0.2 };
// Fertilidad (0..1) y edad en años de un punto: manda la charca más cercana; lejos del agua, la del bioma
export function fertilidad(x, z, ctx, b = biomaBase(x, z)) {
  let f = FERT_BASE[b.bioma], edad = null;
  for (const C of ctx.charcas) { const fc = sat(1 - (Math.hypot(x - C.x, z - C.z) - C.R) / 55); if (fc > f) { f = fc; edad = C.edad; } }
  if (ctx.segs.length && distSenda(x, z, ctx.segs) < 9) f = Math.min(1, f + 0.22);
  return { f, edad };
}
export const ETAPAS = ["suelo desnudo", "hierba y flores", "matorral", "arbolillos", "arboleda", "bosque viejo"];
// Etapa de vegetación (0..5) de la zona de 16 m que contiene el punto, en un año dado
export function etapa(x, z, ano, ctx) {
  const zx = Math.floor(x / 16), zz = Math.floor(z / 16), cx = (zx + 0.5) * 16, cz = (zz + 0.5) * 16;
  ctx = ctx || aguaYSendas(cx, cz, cx, cz);
  const { f, edad } = fertilidad(cx, cz, ctx);
  const e = edad !== null ? edad + (ano - 1) : 6 + hash(zx, zz, 87) * 12 + (ano - 1) * 0.25; // lejos del agua casi no cambia
  return Math.min(5, Math.floor(f * e * 0.55));
}
// Charcas heladas (v3): en la estación fría, las charcas por encima de esta cota se hielan del todo y se cruzan andando
export const COTA_HIELO = 15;
export const charcaHelada = (C, fria) => !!C && fria && C.h0 > COTA_HIELO;
// Nivel del agua de la charca que cubre el punto (o null)
export function agua(x, z) {
  const C = charcaDe(Math.floor(x / CH), Math.floor(z / CH)); if (!C) return null;
  return Math.hypot(x - C.x, z - C.z) < C.R ? C.nivel : null;
}
function alturaBase(x, z) {
  let h = relieve(x, z);
  const C = charcaDe(Math.floor(x / CH), Math.floor(z / CH));
  if (C) { const d = Math.hypot(x - C.x, z - C.z); if (d < C.R * 2) { h += (C.h0 - h) * sstep(C.R * 2, C.R * 1.1, d); h -= 1.6 * sstep(C.R, C.R * 0.3, d); } }
  return h;
}

// ------------------------------------------------------------ LUGARES DE INTERÉS
// Uno por celda de 256 m. Tipo por hash de la celda; las celdas cercanas al inicio están fijadas para que haya de todo.
const NOMBRES_LUGAR = {
  ruina: ["Ruinas del Arco Caído", "Templete Hundido", "Claro de las Columnas", "Portal Olvidado", "Terraza Quebrada", "Atrio de Musgo"],
  santuario: ["Santuario del Alba", "Ermita de Luz", "Fuente Serena", "Faro Dormido"],
  campamento: ["Campamento Abandonado", "Refugio sin Dueño", "Vivac Cenizo", "Tienda de Cartas"],
  cueva: ["Cueva Resonante", "Gruta de Cristal", "Boca de Piedra", "Caverna Callada"],
};
const FIJOS = { "0,0": "santuario", "1,0": "ruina", "0,1": "campamento", "-1,0": "cueva", "0,-1": "ruina", "1,1": "campamento", "-1,-1": "ruina", "1,-1": "cueva", "-1,1": "santuario" };
const FACCION_BIOMA = { bosque: "cartografos", desierto: "orden", pantano: "hijos" };
const cacheLugares = new Map();
export function lugarDeCelda(cx, cz) {
  const k = cx + "," + cz;
  if (cacheLugares.has(k)) return cacheLugares.get(k);
  let L = null;
  for (let t = 0; t < 14 && !L; t++) {
    const x = k === "0,0" ? 24 : (cx + 0.2 + hash(cx, cz, 7 + t * 2) * 0.6) * CELDA, z = k === "0,0" ? 26 : (cz + 0.2 + hash(cx, cz, 8 + t * 2) * 0.6) * CELDA;
    const b = biomaBase(x, z), h = relieve(x, z, b);
    if (h < -2.5 && k !== "0,0") continue;
    if (k !== "0,0" && t < 12) { // ni en simas ni en cañones ni en laderas fuertes
      const S = simaDe(Math.floor(x / SIMA), Math.floor(z / SIMA)); if (S && Math.hypot(x - S.x, z - S.z) < S.R + 70) continue;
      let mal = false; for (const [ox, oz] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) if (factorCanon(x + ox, z + oz) > 0 || Math.abs(relieve(x + ox, z + oz) - h) > 7) mal = true;
      if (mal) continue; }
    let bi = b.bioma; if (bi !== "mar" && h < 0.6 && b.wP < 0.5) bi = "mar";
    const q = hash(cx, cz, 9), tipo = FIJOS[k] || (q < 0.35 ? "ruina" : q < 0.6 ? "santuario" : q < 0.85 ? "campamento" : "cueva");
    const lista = NOMBRES_LUGAR[tipo];
    L = { id: "L" + k, cx, cz, x, z, y: Math.max(h, 1.1), tipo, bioma: bi, faccion: FACCION_BIOMA[bi] || ["cartografos", "orden", "hijos"][Math.floor(hash(cx, cz, 5) * 3)],
      nombre: lista[Math.floor(hash(cx, cz, 6) * lista.length)], rot: hash(cx, cz, 10) * Math.PI * 2 };
  }
  cacheLugares.set(k, L); return L;
}
// Lugares en las celdas alrededor de un punto (radio en celdas)
export function lugaresCerca(x, z, rad = 2) {
  const cx = Math.floor(x / CELDA), cz = Math.floor(z / CELDA), r = [];
  for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) { const L = lugarDeCelda(cx + dx, cz + dz); if (L) r.push(L); }
  return r;
}

export function altura(x, z) {
  let h = alturaBase(x, z);
  const L = lugarDeCelda(Math.floor(x / CELDA), Math.floor(z / CELDA));
  if (L) { const dd = Math.hypot(x - L.x, z - L.z); if (dd < 18) h = h + (L.y - h) * sstep(18, 9, dd); }
  return h;
}
export function bioma(x, z) {
  const b = biomaBase(x, z);
  if (b.bioma !== "mar" && altura(x, z) < 0.6 && b.wP < 0.5) return "mar";
  return b.bioma;
}

// Colores por cara (paleta de ESTILO.md)
const K3 = (h) => new THREE.Color(h);
const C = {
  hierba: [K3(0x2f5a3c), K3(0x274d38), K3(0x376a45), K3(0x1f4a42)],
  arena: [K3(0xdba868), K3(0xe9cd9b), K3(0xcf9a5c)],
  barro: [K3(0x6b7a3e), K3(0x5d6d38), K3(0x76843f)],
  roca: [K3(0x695844), K3(0x4a6460), K3(0x7a6a56)],
  playa: [K3(0xbfac8d), K3(0xd2c09c)],
  fondo: [K3(0x1f5366), K3(0x1a3747)],
  estratos: [K3(0xc98a58), K3(0xe0b070), K3(0xa86a48), K3(0xd89a60), K3(0xb87a50)],
  nieve: [K3(0xe8eef0), K3(0xd6e2ea), K3(0xf4f6f4)],
  senda: K3(0x8a7350), sendaArena: K3(0xb89868), orilla: K3(0x4a4030), charca: K3(0x2a5a58),
  fertil: K3(0x4f9a40), frio: K3(0x8a8650), bruma: K3(0x9ab0b8),
};
const tmpC = new THREE.Color();
// Cota de nieve según la estación (baja en la fría)
export const cotaNieve = (fria) => fria ? 46 : 68;

let ultimoSuelo = 0; // 0 = sin hierba, 1 = hierba, 2 = hierba fértil (lo deja colorCara para los mechones)
function colorCara(x, z, h, pend, r, ctx) {
  const b = biomaBase(x, z), des = b.wD > 0.5; ultimoSuelo = 0;
  let set = null, hierba = false;
  if (h < -0.3) set = C.fondo;
  else if (h > ctx.nieve + fbm(x * 0.04, z * 0.04, 31, 2) * 6 && pend < 0.8) set = C.nieve;
  else if (pend > 0.6) { // roca desnuda; en el desierto y en los cantiles, estratos de colores
    if (des || b.wD > 0.25) { tmpC.copy(C.estratos[((Math.floor((h + fbm(x * 0.02, z * 0.02, 32, 2) * 2.5) / 2.6) % 5) + 5) % 5]); return bruma(tmpC, x, z); }
    tmpC.copy(C.roca[((Math.floor(h / 3.5) % 3) + 3) % 3]); if (r > 0.6) tmpC.multiplyScalar(0.92); return bruma(tmpC, x, z);
  }
  if (!set) {
    for (const Cc of ctx.charcas) { const d = Math.hypot(x - Cc.x, z - Cc.z); if (d < Cc.R * 0.72) { tmpC.copy(C.charca); return tmpC; } if (d < Cc.R * 1.3) { tmpC.copy(C.orilla).lerp(C.barro[0], r * 0.5); return tmpC; } }
    if (ctx.segs.length && h > 0.5 && distSenda(x, z, ctx.segs) < 2.3) { tmpC.copy(des ? C.sendaArena : C.senda); if (r > 0.5) tmpC.multiplyScalar(0.93); return bruma(tmpC, x, z); }
    if (b.wP > 0.5) set = C.barro;
    else if (h < 1.3 && b.wP < 0.5) set = C.playa;
    else if (des) set = C.arena;
    else { set = C.hierba; hierba = true; }
  }
  tmpC.copy(set[Math.floor(r * set.length) % set.length]);
  if (hierba) {
    if (b.wD > 0.2) tmpC.lerp(C.arena[0], b.wD); if (b.wP > 0.2) tmpC.lerp(C.barro[0], b.wP);
    const f = fertilidad(x, z, ctx, b).f; if (f > 0.5) tmpC.lerp(C.fertil, (f - 0.5) * 0.9);
    ultimoSuelo = f > 0.6 ? 2 : 1;
    if (ctx.fria) tmpC.lerp(C.frio, 0.42);
    if (h > 34) tmpC.lerp(C.roca[0], Math.min(1, (h - 34) / 12));
  } else if (des && set === C.arena) { const f = fertilidad(x, z, ctx, b).f; if (f > 0.4) tmpC.lerp(C.fertil, (f - 0.4) * 0.8); }
  return bruma(tmpC, x, z);
}
// El fondo de simas y cañones se ve velado
function bruma(c, x, z) { const p = profundidad(x, z); if (p > 0.05) c.lerp(C.bruma, p * 0.42); return c; }

const matTerreno = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
const matPantano = new THREE.MeshStandardMaterial({ color: 0x3d8d9b, emissive: 0x1f5366, emissiveIntensity: 0.45, transparent: true, opacity: 0.74, flatShading: true, roughness: 0.3 });
// Niebla baja: disco con textura de mancha suave; main.js mueve su opacidad (más al amanecer y en la estación fría)
const texMancha = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.55, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 14 + (i * 37) % 40, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, q = g.createRadialGradient(x, y, 0, x, y, 18); q.addColorStop(0, "rgba(255,255,255,.22)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
  return new THREE.CanvasTexture(c); })();
export const matNieblaBaja = new THREE.MeshBasicMaterial({ color: 0xe6eef2, map: texMancha, transparent: true, opacity: 0.35, depthWrite: false, fog: false });
// Bruma sobre las charcas al amanecer: main.js mueve su opacidad con la hora
export const matNieblaCharca = new THREE.MeshBasicMaterial({ color: 0xe8eef0, transparent: true, opacity: 0, depthWrite: false, fog: false });

// Deco que puede no existir todavía: devuelve null si el modelo viene vacío
function decoSeguro(tipo, v = 0) {
  try { const m = deco(tipo, v); return m && m.children.length ? m : null; } catch (e) { return null; }
}
function islaProvisional() {
  const g = new THREE.Group(), M = (geo, c, o = {}) => new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9, ...o }));
  const roca = M(new THREE.ConeGeometry(6, 9, 7), 0x5a4a5c); roca.rotation.x = Math.PI; roca.position.y = -4.5; g.add(roca);
  const top = M(new THREE.CylinderGeometry(6.3, 6, 0.9, 7), 0x4f7a4a); top.position.y = 0.2; g.add(top);
  for (let i = 0; i < 3; i++) { const c = M(new THREE.ConeGeometry(0.5, 2.2 + i * 0.6, 5), 0x8fd0f0, { emissive: 0x4fa0d0, emissiveIntensity: 0.7 }); c.position.set(-2 + i * 1.6, 1.6, 1.4 - i); g.add(c); }
  for (const x of [-1, 1]) { const c = M(new THREE.CylinderGeometry(0.3, 0.35, 2.6, 6), 0x9aa49a); c.position.set(x * 1.5, 1.8, -1.5); g.add(c); }
  return g;
}

// Funde las mallas estáticas de un objeto en una por material: mismas formas y colores con muchas menos llamadas de dibujo.
// Las piezas que no son mallas normales (sprites, luces, mallas con huesos o con varios materiales) se conservan tal cual.
export function fundir(obj) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), porMat = new Map(), resto = [];
  obj.traverse(o => {
    if (o === obj) return;
    if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.geometry && o.geometry.attributes.position && !o.morphTargetInfluences) {
      if (!porMat.has(o.material)) porMat.set(o.material, []);
      porMat.get(o.material).push(o);
    } else if (o.isSprite || o.isLight || o.isPoints || o.isLine || o.isMesh) resto.push(o);
  });
  const g = new THREE.Group(); g.userData = { ...obj.userData };
  for (const [mat, lista] of porMat) {
    const conUV = !!mat.map && lista.every(o => o.geometry.attributes.uv), conColor = lista.every(o => o.geometry.attributes.color), geos = [];
    for (const o of lista) {
      let ge = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(ge.attributes)) if (k !== "position" && k !== "normal" && !(k === "uv" && conUV) && !(k === "color" && conColor)) ge.deleteAttribute(k);
      if (!ge.attributes.normal) ge.computeVertexNormals();
      ge.morphAttributes = {}; ge.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); geos.push(ge);
    }
    const u = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); if (!u) continue;
    const m = new THREE.Mesh(u, mat); m.castShadow = lista.some(o => o.castShadow); m.receiveShadow = lista.some(o => o.receiveShadow); m.renderOrder = lista[0].renderOrder; g.add(m);
  }
  for (const o of resto) { const c = o.clone(false); new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).decompose(c.position, c.quaternion, c.scale); g.add(c); }
  return g;
}
// Islas flotantes: un prototipo fundido por variante, con sus materiales sin niebla; todas las islas lo comparten
const protoIsla = new Map();
function islaFundida(v) {
  if (!protoIsla.has(v)) { const m = decoSeguro("isla-flotante", v) || islaProvisional(), vistos = new Map();
    m.traverse(o => { if (o.isMesh && o.material) { if (!vistos.has(o.material)) { const c = o.material.clone(); c.fog = false; vistos.set(o.material, c); } o.material = vistos.get(o.material); o.castShadow = false; } });
    protoIsla.set(v, fundir(m)); }
  return protoIsla.get(v).clone();
}
// Parches de flores ya fundidos (8 variantes compartidas)
let parchesFlores = null;
function parcheFlores(r) {
  if (!parchesFlores) { const rr = rng(4711); parchesFlores = []; for (let i = 0; i < 8; i++) parchesFlores.push(fundir(flores(rr))); }
  return parchesFlores[Math.floor(r() * 8) % 8].clone();
}
// Torre sencilla para ver de lejos (la de verdad tiene miles de triángulos)
const geoTorreLejos = new THREE.CylinderGeometry(0.42, 0.5, 1, 7), matTorreLejos = {};
function torreLejos(caja, color) {
  const k = color; if (!matTorreLejos[k]) matTorreLejos[k] = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 });
  const m = new THREE.Mesh(geoTorreLejos, matTorreLejos[k]), t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
  m.scale.set(t.x / 0.92, t.y, t.z / 0.92); m.position.copy(c); return m;
}

// ------------------------------------------------------------ HITOS (v2)
// Uno por celda de 80 m, con los modelos de la v1 a otra escala y con otro tinte según el bioma.
const HITO = 80;
const TIPOS_HITO = {
  bosque: ["arbol-colosal", "seta-gigante", "aguja", "arco-monumental", "pino-colosal", "torre", "farallon"],
  desierto: ["aguja", "arco-monumental", "torre-natural", "torre", "reliquia-gigante", "arco-natural"],
  pantano: ["seta-gigante", "aguja", "ruina-sumergida", "islote", "arbol-colosal"],
  mar: ["farallon", "arco-natural", "ruina-sumergida", "torre"],
};
export const NOMBRE_HITO = { "arbol-colosal": "Árbol colosal", "pino-colosal": "Pino colosal", "seta-gigante": "Seta gigante", aguja: "Aguja de cristal", "arco-monumental": "Arco monumental", torre: "Torre en ruinas",
  farallon: "Farallón", "torre-natural": "Torre natural", "arco-natural": "Arco natural", "ruina-sumergida": "Ruina sumergida", "reliquia-gigante": "Reliquia gigante", islote: "Islote de musgo flotante" };
const HITO_GRANDE = new Set(["arbol-colosal", "pino-colosal", "aguja", "arco-monumental", "reliquia-gigante", "seta-gigante"]);
const tipoCrudo = (a, b, bi) => { const l = TIPOS_HITO[bi]; return l[Math.floor(hash(a, b, 93) * l.length)]; };
const cacheHitos = new Map();
export function hitoDeCelda(a, b) {
  const k = a + "," + b; if (cacheHitos.has(k)) return cacheHitos.get(k);
  let H = null;
  for (let t = 0; t < 4 && !H; t++) {
    const x = (a + 0.2 + hash(a, b, 91 + t * 3) * 0.6) * HITO, z = (b + 0.2 + hash(a, b, 92 + t * 3) * 0.6) * HITO;
    if (Math.hypot(x, z) < 42) continue;
    const L = lugarDeCelda(Math.floor(x / CELDA), Math.floor(z / CELDA)); if (L && Math.hypot(x - L.x, z - L.z) < 40) continue;
    const Cc = charcaDe(Math.floor(x / CH), Math.floor(z / CH)); if (Cc && Math.hypot(x - Cc.x, z - Cc.z) < Cc.R * 1.5 + 6) continue;
    const y = altura(x, z); let bi = biomaBase(x, z).bioma; if (y < 0.3 && bi !== "pantano") bi = "mar";
    if (profundidad(x, z) > 0.2 || (Math.abs(altura(x + 5, z) - y) > 5 && t < 3)) continue;
    let l = TIPOS_HITO[bi], tipo = l[Math.floor(hash(a, b, 93) * l.length)];
    for (let n = 0; n < l.length && (tipo === tipoCrudo(a - 1, b, bi) || tipo === tipoCrudo(a, b - 1, bi)); n++) tipo = l[(l.indexOf(tipo) + 1) % l.length]; // nunca dos iguales contiguos
    if (y < -3 && tipo !== "farallon" && tipo !== "arco-natural") tipo = "farallon";
    H = { id: "H" + k, a, b, x, z, y, tipo, bioma: bi, nombre: NOMBRE_HITO[tipo], grande: HITO_GRANDE.has(tipo), rot: hash(a, b, 94) * 6.283, s: hash(a, b, 95), edad: hash(a, b, 96) };
  }
  cacheHitos.set(k, H); return H;
}
export function hitosCerca(x, z, r) {
  const res = [];
  for (let b = Math.floor((z - r) / HITO); b <= Math.floor((z + r) / HITO); b++) for (let a = Math.floor((x - r) / HITO); a <= Math.floor((x + r) / HITO); a++) { const H = hitoDeCelda(a, b); if (H && Math.hypot(H.x - x, H.z - z) <= r) res.push(H); }
  return res;
}
const TINTE = { aguja: { bosque: 0xb48cf0, desierto: 0xa8dcff, pantano: 0x5fe8d0, mar: 0xa8dcff }, piedra: { desierto: 0xd8a870 } };
// Prototipos de hito, uno por tipo, tinte y variante: se clonan (comparten geometría y materiales)
const protoHito = new Map();
function tintar(obj, hex, k, emisivo = false) {
  const c = new THREE.Color(hex), vistos = new Map();
  obj.traverse(o => { if (!o.isMesh || !o.material || o.material.side === THREE.BackSide) return;
    if (!vistos.has(o.material)) { const m = o.material.clone(); m.color.lerp(c, k); if (emisivo && m.emissive) { m.emissive.copy(c); m.emissiveIntensity = 0.55; } vistos.set(o.material, m); }
    o.material = vistos.get(o.material); });
  return obj;
}
function sinUso(o) { delete o.userData.recurso; delete o.userData.solido; return o; }
function crearHito(H) {
  const v = Math.floor(H.s * 3), viejo = H.edad > 0.5, clave = [H.tipo, H.tipo === "aguja" || H.tipo === "arco-monumental" || H.tipo === "torre" ? H.bioma : "", v, viejo].join("|");
  if (!protoHito.has(clave)) {
    const g = new THREE.Group(); let radio = 2;
    const D = (tipo, vv = v) => sinUso(decoSeguro(tipo, vv) || new THREE.Group());
    const piedra = (o) => { if (H.bioma === "desierto") tintar(o, TINTE.piedra.desierto, 0.55); else if (viejo) tintar(o, 0x4f7a4a, 0.3); return o; }; // las ruinas más viejas, con más musgo
    switch (H.tipo) {
      case "arbol-colosal": { const m = D("arbol"); m.scale.setScalar(5.5); g.add(m); radio = 3.2; break; }
      case "pino-colosal": { const m = D("pino"); m.scale.setScalar(6.5); g.add(m); radio = 2.6; break; }
      case "seta-gigante": { const m = D("setaBrillante"); m.scale.setScalar(11); g.add(m); radio = 1.6; break; }
      case "aguja": { const m = tintar(D("cristal"), TINTE.aguja[H.bioma], 0.7, true); m.scale.set(16, 24, 16); g.add(m); radio = 5; break; }
      case "arco-monumental": { const m = piedra(D("arco")); m.scale.setScalar(4.6); g.add(m); radio = 0; g.userData.pilares = 7; break; }
      case "torre": { const cerca = new THREE.Group(), lejos = new THREE.Group(), color = H.bioma === "desierto" ? 0xb89468 : viejo ? 0x64746c : 0x6c7478;
        for (let i = 0; i < (v === 0 ? 3 : 1); i++) { const m = piedra(D("columna", i)); m.scale.set(3.6, 4.2 - i * 0.9, 3.6); m.position.x = i * 6.5; cerca.add(m); m.updateMatrixWorld(true); lejos.add(torreLejos(new THREE.Box3().setFromObject(m), color)); }
        const lod = new THREE.LOD(); lod.addLevel(fundir(cerca), 0); lod.addLevel(lejos, 130); g.add(lod); g.userData.sinFundir = true; radio = 2.2; break; } // de lejos, torre sencilla
      case "farallon": { for (let i = 0; i < 4; i++) { const m = D("roca", i % 3); const e = 9 - i * 1.9; m.scale.set(e, e * 2.4, e); m.position.set(Math.sin(i * 2.1) * i * 1.6, i * 5.2 - 4, Math.cos(i * 2.1) * i * 1.6); m.rotation.y = i * 1.3; g.add(m); } radio = 7; break; }
      case "torre-natural": { for (let i = 0; i < 4; i++) { const m = D("rocaArena", i % 3); const e = 6.5 - i * 1.2; m.scale.set(e, e * 1.5, e); m.position.y = i * 5.6 - 1; m.rotation.y = i * 2; g.add(m); } radio = 6; break; }
      case "arco-natural": { const t = H.bioma === "desierto" ? "rocaArena" : "roca";
        for (const sx of [-1, 1]) { const m = D(t, sx > 0 ? 1 : 0); m.scale.set(5, 11, 5); m.position.set(sx * 8.5, -2, 0); g.add(m); }
        const d = D(t, 2); d.scale.set(14, 3.4, 5); d.position.y = 11.5; g.add(d); radio = 0; g.userData.pilares = 8.5; break; }
      case "ruina-sumergida": { const m = crearLugar(v ? "santuario" : "ruina", H.bioma); if (viejo) tintar(m, 0x4f7a4a, 0.25); m.scale.setScalar(1.5); m.position.y = -2.4; m.rotation.z = 0.12; g.add(m); radio = 4.5; break; }
      case "reliquia-gigante": { const m = crearObjeto("reliquia"); m.scale.setScalar(12); m.position.y = 2.5; m.rotation.set(0.5, 0, 0.35); g.add(m); radio = 4; break; }
      case "islote": { const m = D("isla-flotante"); m.scale.setScalar(0.75); m.position.y = 7; g.add(m); radio = 0; break; }
    }
    g.userData.radio = radio; const pilares = g.userData.pilares, gf = g.userData.sinFundir ? g : fundir(g); gf.userData = { radio, pilares }; protoHito.set(clave, gf);
  }
  const p = protoHito.get(clave), m = p.clone(); m.userData = { ...p.userData };
  m.position.set(H.x, H.y - 0.15, H.z); m.rotation.y = H.rot; m.scale.multiplyScalar(0.85 + H.s * 0.5);
  return m;
}
// Pila de piedras (marca de ruta), tocón y tronco caído: piezas sencillas hechas aquí
const matPiedra = new THREE.MeshStandardMaterial({ color: 0x8f8a78, flatShading: true, roughness: 0.9 }), matPiedra2 = new THREE.MeshStandardMaterial({ color: 0x74705f, flatShading: true, roughness: 0.9 });
const matTronco = new THREE.MeshStandardMaterial({ color: 0x5a4030, flatShading: true, roughness: 0.9 }), matCorte = new THREE.MeshStandardMaterial({ color: 0xc8a878, flatShading: true, roughness: 0.9 });
const geoPiedra = new THREE.DodecahedronGeometry(0.34, 0), geoTocon = new THREE.CylinderGeometry(0.3, 0.38, 0.5, 7), geoCorte = new THREE.CylinderGeometry(0.27, 0.27, 0.04, 7), geoTronco = new THREE.CylinderGeometry(0.26, 0.3, 3.2, 7);
function pilaPiedras() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geoPiedra, i % 2 ? matPiedra2 : matPiedra); const e = 1.1 - i * 0.22; m.scale.set(e, e * 0.62, e); m.position.y = 0.12 + i * 0.3; m.rotation.y = i * 1.7; m.castShadow = true; g.add(m); } return g; }
function tocon() { const g = new THREE.Group(), a = new THREE.Mesh(geoTocon, matTronco), b = new THREE.Mesh(geoCorte, matCorte); a.position.y = 0.25; b.position.y = 0.51; a.castShadow = true; g.add(a, b); return g; }
function troncoCaido() { const g = new THREE.Group(), a = new THREE.Mesh(geoTronco, matTronco); a.rotation.z = Math.PI / 2; a.position.y = 0.26; a.castShadow = true; g.add(a); return g; }
// Flores de la estación verde
const geoFlor = new THREE.ConeGeometry(0.09, 0.14, 5), geoTallo = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 3), matTallo = new THREE.MeshStandardMaterial({ color: 0x4f9a40, flatShading: true });
const matFlor = [0xf2d060, 0xf0a0c0, 0xe8e8f8, 0xb48cf0].map(c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: 0.15 }));
function flores(r) { const g = new THREE.Group(), mf = matFlor[Math.floor(r() * 4)]; for (let i = 0; i < 6; i++) { const x = (r() - .5) * 1.6, z = (r() - .5) * 1.6, t = new THREE.Mesh(geoTallo, matTallo), f = new THREE.Mesh(geoFlor, mf); t.position.set(x, 0.15, z); f.position.set(x, 0.34, z); f.rotation.x = Math.PI; g.add(t, f); } return g; }

const _rayo = new THREE.Raycaster(), _o = new THREE.Vector3(), _abajo = new THREE.Vector3(0, -1, 0);
// Mechón de hierba: tres briznas cruzadas. El color (verde o pajizo según la estación) va en el material; el viento lo mece en el sombreador
const geoMechon = (() => { const p = [], n = [], c = []; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, cx = Math.cos(a), sz = Math.sin(a), d = 0.05 + (i % 3) * 0.07, ox = Math.cos(a * 2.3) * d, oz = Math.sin(a * 1.7) * d, h = 0.26 + (i % 4) * 0.07, inc = 0.06 + (i % 2) * 0.06;
    p.push(ox - cx * 0.035, 0, oz - sz * 0.035, ox + cx * 0.035, 0, oz + sz * 0.035, ox + sz * inc, h, oz - cx * inc); for (let k = 0; k < 3; k++) n.push(0, 1, 0); c.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1.15, 1.15, 1.15); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); return g; })();
export const uHierba = { uT: { value: 0 }, uViento: { value: new THREE.Vector3(1, 0, 0.5) } };
export const matHierba = new THREE.MeshLambertMaterial({ color: 0x5fa040, side: THREE.DoubleSide, vertexColors: true });
matHierba.onBeforeCompile = (sh) => { sh.uniforms.uT = uHierba.uT; sh.uniforms.uViento = uHierba.uViento;
  sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); // misma luz por las dos caras
  sh.vertexShader = "uniform float uT; uniform vec3 uViento;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float fase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
      float mec = (sin(uT * 1.9 + fase) * 0.5 + 0.5) * uViento.z * transformed.y * 0.55;
      transformed.x += uViento.x * mec; transformed.z += uViento.y * mec;
    #endif`); };
const _mm = new THREE.Matrix4(), _v3 = new THREE.Vector3(), _cc = new THREE.Color();
const LEJOS = 6, SEG_L = 8;
const geoDisco = new THREE.CircleGeometry(1, 22);
export class Mundo {
  constructor(escena) {
    this.escena = escena; this.chunks = new Map(); this.radio = 2;
    this.descubiertos = new Set(); this.recogidos = new Set();
    this.islas = new Map(); this.grupoIslas = new THREE.Group(); escena.add(this.grupoIslas);
    this.lejanos = new Map(); this.hitos = new Map(); this.grupoHitos = new THREE.Group(); escena.add(this.grupoHitos);
    this.ano = 1; this.fria = false; this.viento = { x: 1, z: 0, f: 0.5 };
  }
  clave(cx, cz) { return cx + "," + cz; }
  // Año y estación: al cambiar, los trozos se rehacen poco a poco (vegetación, color de la hierba y cota de nieve)
  ponerTiempo(ano, fria) { if (ano === this.ano && fria === this.fria) return false; this.ano = ano; this.fria = fria; return true; }
  get sello() { return this.ano * 2 + (this.fria ? 1 : 0); }
  quitarChunk(k, ch) { this.escena.remove(ch.grupo); ch.geo.dispose(); if (ch.hierba) ch.hierba.dispose(); for (const g of ch.geos) g.dispose(); this.chunks.delete(k); }
  actualizar(px, pz) {
    const cx = Math.floor(px / TAM), cz = Math.floor(pz / TAM), nuevos = [];
    this.descubiertos.add(this.clave(cx, cz));
    for (let dz = -this.radio; dz <= this.radio; dz++) for (let dx = -this.radio; dx <= this.radio; dx++) {
      const k = this.clave(cx + dx, cz + dz);
      if (!this.chunks.has(k)) { this.chunks.set(k, this.crearChunk(cx + dx, cz + dz, Math.max(Math.abs(dx), Math.abs(dz)) > 1)); nuevos.push(k); if (nuevos.length >= 2) break; }
    }
    for (const [k, ch] of this.chunks) {
      if (Math.abs(ch.cx - cx) > this.radio + 1 || Math.abs(ch.cz - cz) > this.radio + 1) this.quitarChunk(k, ch);
    }
    // Un trozo de otra estación por llamada: se quita y la siguiente pasada lo vuelve a crear
    // También se rehace el trozo que cambia de cerca a lejos o al revés: lejos, su vegetación va fundida en pocas piezas (menos llamadas de dibujo);
    // cerca (los 9 trozos alrededor del jugador), cada planta es un objeto que se mece y se puede recoger
    if (!nuevos.length) for (const [k, ch] of this.chunks) { const lejos = Math.max(Math.abs(ch.cx - cx), Math.abs(ch.cz - cz)) > 1;
      if (ch.sello !== this.sello || ch.lejos !== lejos) { this.quitarChunk(k, ch); this.chunks.set(k, this.crearChunk(ch.cx, ch.cz, lejos)); nuevos.push(k); break; } }
    this.actualizarLejanos(cx, cz); this.actualizarHitos(px, pz);
    this.actualizarIslas(px, pz);
    return nuevos.length;
  }
  // Relieve lejano simplificado: da horizonte más allá de los trozos con detalle
  actualizarLejanos(cx, cz) {
    let n = 0;
    for (let dz = -LEJOS; dz <= LEJOS && n < 3; dz++) for (let dx = -LEJOS; dx <= LEJOS && n < 3; dx++) {
      const k = this.clave(cx + dx, cz + dz), v = this.lejanos.get(k);
      if (v && v.sello === this.sello) continue;
      if (v) { this.escena.remove(v.malla); v.malla.geometry.dispose(); }
      this.lejanos.set(k, this.crearLejano(cx + dx, cz + dz)); n++;
    }
    for (const [k, v] of this.lejanos) {
      if (Math.abs(v.cx - cx) > LEJOS + 1 || Math.abs(v.cz - cz) > LEJOS + 1) { this.escena.remove(v.malla); v.malla.geometry.dispose(); this.lejanos.delete(k); }
      else v.malla.visible = !this.chunks.has(k);
    }
  }
  crearLejano(cx, cz) {
    const x0 = cx * TAM, z0 = cz * TAM, paso = TAM / SEG_L, hs = [], pos = [], col = [], ctx = { charcas: [], segs: [], fria: this.fria, nieve: cotaNieve(this.fria) };
    for (let j = 0; j <= SEG_L; j++) for (let i = 0; i <= SEG_L; i++) { const x = x0 + i * paso, z = z0 + j * paso; hs.push([x, altura(x, z) - 0.6, z]); }
    const V = (i, j) => hs[j * (SEG_L + 1) + i], n = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    const tri = (a, b, c) => { pos.push(...a, ...b, ...c);
      n.crossVectors(u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
      const mx = (a[0] + b[0] + c[0]) / 3, mz = (a[2] + b[2] + c[2]) / 3, cc = colorCara(mx, mz, (a[1] + b[1] + c[1]) / 3, 1 - Math.abs(n.y), hash(Math.floor(mx), Math.floor(mz), 13), ctx);
      for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b); };
    for (let j = 0; j < SEG_L; j++) for (let i = 0; i < SEG_L; i++) { const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1); tri(a, c, d); tri(a, d, b); }
    // Faldón: tapa las rendijas con los trozos vecinos de otro detalle
    const falda = (a, b) => { const a2 = [a[0], a[1] - 14, a[2]], b2 = [b[0], b[1] - 14, b[2]]; tri(a, a2, b); tri(b, a2, b2); tri(a, b, a2); tri(b, b2, a2); };
    for (let i = 0; i < SEG_L; i++) { falda(V(i, 0), V(i + 1, 0)); falda(V(i, SEG_L), V(i + 1, SEG_L)); falda(V(0, i), V(0, i + 1)); falda(V(SEG_L, i), V(SEG_L, i + 1)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const malla = new THREE.Mesh(geo, matTerreno); malla.matrixAutoUpdate = false; this.escena.add(malla);
    return { cx, cz, malla, sello: this.sello };
  }
  // Hitos: se cargan alrededor del jugador (lejos, para que siempre haya alguno a la vista)
  actualizarHitos(px, pz) {
    let n = 0;
    for (const H of hitosCerca(px, pz, 430)) { if (this.hitos.has(H.id)) continue; const obj = crearHito(H); obj.traverse(o => { if (o.isMesh) o.castShadow = false; });
      this.grupoHitos.add(obj); const R = (obj.userData.radio || 0) * obj.scale.x, sol = [];
      if (R) sol.push({ x: H.x, z: H.z, r: R });
      if (obj.userData.pilares) for (const sx of [-1, 1]) { const d = obj.userData.pilares * obj.scale.x * sx; sol.push({ x: H.x + Math.cos(H.rot) * d, z: H.z - Math.sin(H.rot) * d, r: 2.2 * obj.scale.x }); }
      this.hitos.set(H.id, { H, obj, solidos: sol }); if (++n >= 3) break; }
    for (const [k, v] of this.hitos) if (Math.hypot(v.H.x - px, v.H.z - pz) > 500) { this.grupoHitos.remove(v.obj); this.hitos.delete(k); }
  }
  // Islas flotantes: grandes y cercanas (celdas de 200 m), a 35–120 m de altura
  actualizarIslas(px, pz) {
    const IC = 200, ix = Math.floor(px / IC), iz = Math.floor(pz / IC);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const a = ix + dx, b = iz + dz, k = a + "," + b;
      if (this.islas.has(k) || hash(a, b, 51) > 0.62) continue;
      const x = (a + 0.15 + hash(a, b, 52) * 0.7) * IC, z = (b + 0.15 + hash(a, b, 53) * 0.7) * IC;
      if (Math.hypot(x, z) < 60) continue;
      const m = islaFundida(Math.floor(hash(a, b, 54) * 3));
      const y = Math.max(altura(x, z), 0) + 35 + hash(a, b, 55) * 85; m.position.set(x, y, z); m.rotation.y = hash(a, b, 56) * 6.28; m.scale.setScalar(2.6 + hash(a, b, 57) * 4);
      m.userData.base = y; m.userData.fase = hash(a, b, 58) * 6; this.grupoIslas.add(m); this.islas.set(k, m);
    }
    for (const [k, m] of this.islas) if (Math.hypot(m.position.x - px, m.position.z - pz) > 1100) { this.grupoIslas.remove(m); this.islas.delete(k); }
  }
  // Islas que suben y bajan, viento global y vegetación que se mece cerca del jugador
  animar(t, px = 0, pz = 0) {
    for (const m of this.islas.values()) m.position.y = m.userData.base + Math.sin(t * 0.4 + m.userData.fase) * 1.2;
    const a = 0.7 + Math.sin(t * 0.011) * 1.3, f = 0.55 + 0.35 * Math.sin(t * 0.063) + 0.1 * Math.sin(t * 0.31);
    this.viento.x = Math.cos(a); this.viento.z = Math.sin(a); this.viento.f = f; uHierba.uT.value = t; uHierba.uViento.value.set(Math.cos(a), Math.sin(a), f);
    const cx = Math.floor(px / TAM), cz = Math.floor(pz / TAM);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const ch = this.chunks.get(this.clave(cx + dx, cz + dz)); if (!ch) continue;
      for (const m of ch.mecibles) { const o = m.obj, w = Math.sin(t * (1.1 + m.k * 0.5) + m.fase) * 0.5 + 0.5; o.rotation.x = this.viento.z * f * m.amp * w; o.rotation.z = -this.viento.x * f * m.amp * w; } }
  }
  // todo = true: olvida también hitos e islas (cuando los modelos GLB terminan de cargar)
  limpiar(todo = false) {
    if (todo) { protoHito.clear(); protoIsla.clear(); for (const v of this.hitos.values()) this.grupoHitos.remove(v.obj); this.hitos.clear(); for (const m of this.islas.values()) this.grupoIslas.remove(m); this.islas.clear(); }
    for (const [k, ch] of this.chunks) this.quitarChunk(k, ch);
    this.descubiertos.clear(); this.recogidos.clear();
  }
  // Marca como pisados los trozos en un radio (m): lo usan los santuarios
  revelar(x, z, r) {
    const c0 = Math.floor((x - r) / TAM), c1 = Math.floor((x + r) / TAM), d0 = Math.floor((z - r) / TAM), d1 = Math.floor((z + r) / TAM);
    for (let j = d0; j <= d1; j++) for (let i = c0; i <= c1; i++) { const cxm = (i + 0.5) * TAM, czm = (j + 0.5) * TAM; if (Math.hypot(cxm - x, czm - z) <= r + TAM * 0.4) this.descubiertos.add(this.clave(i, j)); }
  }
  // Porcentaje explorado = pisado / (pisado + frontera sin explorar): nunca llega a 100
  porcentaje() {
    const front = new Set();
    for (const k of this.descubiertos) { const [cx, cz] = k.split(",").map(Number);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const kk = this.clave(cx + dx, cz + dz); if (!this.descubiertos.has(kk)) front.add(kk); } }
    const n = this.descubiertos.size; return n ? Math.min(99, Math.floor(100 * n / (n + front.size))) : 0;
  }
  crearChunk(cx, cz, lejos = false) {
    const grupo = new THREE.Group(), decoG = new THREE.Group(), x0 = cx * TAM, z0 = cz * TAM, paso = TAM / SEG;
    const ctx = { ...aguaYSendas(x0, z0, x0 + TAM, z0 + TAM), fria: this.fria, nieve: cotaNieve(this.fria) };
    const pos = [], col = [], hs = [];
    for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
      const jx = (hash(cx * SEG + i, cz * SEG + j, 11) - 0.5) * paso * 0.35 * (i > 0 && i < SEG && j > 0 && j < SEG ? 1 : 0);
      const jz = (hash(cx * SEG + i, cz * SEG + j, 12) - 0.5) * paso * 0.35 * (i > 0 && i < SEG && j > 0 && j < SEG ? 1 : 0);
      const x = x0 + i * paso + jx, z = z0 + j * paso + jz; hs.push([x, altura(x, z), z]);
    }
    const V = (i, j) => hs[j * (SEG + 1) + i], nn = new THREE.Vector3(), u1 = new THREE.Vector3(), u2 = new THREE.Vector3();
    const tri = (a, b, c) => {
      pos.push(...a, ...b, ...c);
      const mx = (a[0] + b[0] + c[0]) / 3, mz = (a[2] + b[2] + c[2]) / 3, my = (a[1] + b[1] + c[1]) / 3;
      nn.crossVectors(u1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), u2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
      const cc = colorCara(mx, mz, my, 1 - Math.abs(nn.y), hash(Math.floor(mx * 3), Math.floor(mz * 3), 13), ctx);
      for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b);
      if (ultimoSuelo && nn.y > 0.72) triHierba.push(a, b, c, ultimoSuelo);
    };
    const triHierba = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1);
      if ((i + j) % 2) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const suelo = new THREE.Mesh(geo, matTerreno); suelo.receiveShadow = true; grupo.add(suelo); geo.computeBoundingBox();
    // Mechones de hierba (v3): por instancias, sobre los triángulos de hierba del propio trozo (así pisan justo la malla)
    let hierba = null;
    { const Lh = lugarDeCelda(Math.floor((x0 + TAM / 2) / CELDA), Math.floor((z0 + TAM / 2) / CELDA)), paso3 = lejos ? 3 : 1, REP = lejos ? 2 : 5, nMax = Math.ceil(triHierba.length / 4 / paso3) * REP, rr = rng(Math.floor(hash(cx, cz, 41) * 1e9) + 7);
      if (nMax > 0) { hierba = new THREE.InstancedMesh(geoMechon, matHierba, nMax); let n = 0;
        for (let t = 0; t < triHierba.length; t += 4 * paso3) for (let rep = 0; rep < REP; rep++) { const a = triHierba[t], b = triHierba[t + 1], c = triHierba[t + 2], k = triHierba[t + 3];
          let u = rr(), v = rr(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, x = a[0] * u + b[0] * v + c[0] * w, y = a[1] * u + b[1] * v + c[1] * w, z = a[2] * u + b[2] * v + c[2] * w;
          if (Lh && Math.hypot(x - Lh.x, z - Lh.z) < 9) continue; if (Math.hypot(x, z) < 3) continue;
          const e = (0.8 + rr() * 0.9) * (k > 1 ? 1.3 : 1); _mm.makeRotationY(rr() * 6.283).scale(_v3.set(e, e * (0.8 + rr() * 0.6), e)).setPosition(x, y - 0.03, z); hierba.setMatrixAt(n, _mm);
          const g = 0.78 + rr() * 0.3; hierba.setColorAt(n, _cc.setRGB(g * (k > 1 ? 0.9 : 1), g, g * (k > 1 ? 0.85 : 1))); n++; }
        hierba.count = n; hierba.instanceMatrix.needsUpdate = true; if (hierba.instanceColor) hierba.instanceColor.needsUpdate = true; hierba.receiveShadow = true; hierba.frustumCulled = true; hierba.computeBoundingSphere(); grupo.add(hierba); } }

    const bc = biomaBase(x0 + TAM / 2, z0 + TAM / 2);
    if (bc.wP > 0.3) {
      const agua = new THREE.Mesh(new THREE.PlaneGeometry(TAM, TAM), matPantano); agua.rotation.x = -Math.PI / 2;
      agua.position.set(x0 + TAM / 2, 0.42, z0 + TAM / 2); grupo.add(agua);
    }

    // Lugar de interés de la celda (si cae en este trozo)
    const L = lugarDeCelda(Math.floor((x0 + TAM / 2) / CELDA), Math.floor((z0 + TAM / 2) / CELDA));
    const solidos = [], recursos = [], mecibles = [];
    let lugar = null;
    if (L && L.x >= x0 && L.x < x0 + TAM && L.z >= z0 && L.z < z0 + TAM) lugar = this.colocarLugar(L, grupo, solidos, recursos);
    const dentro = (x, z) => x >= x0 && x < x0 + TAM && z >= z0 && z < z0 + TAM;
    const MECE = { arbol: 0.03, pino: 0.025, palmera: 0.05, arbolMuerto: 0.02, arbusto: 0.05, helecho: 0.09, juncos: 0.13, arbusto_seco: 0.07 };
    const poner = (tipo, x, z, s, k, y, obj) => {
      if (k && this.recogidos.has(k)) return null;
      const m = obj || deco(tipo, Math.floor(hash(Math.floor(x * 7), Math.floor(z * 7), 14) * 3));
      m.position.set(x, y ?? altura(x, z) - 0.05, z); m.rotation.y = hash(Math.floor(x * 5), Math.floor(z * 5), 15) * 6.283; m.scale.setScalar(s); decoG.add(m);
      if (m.userData.solido) solidos.push({ x, z, r: m.userData.solido * s });
      if (m.userData.recurso && k) recursos.push({ obj: m, tipo: m.userData.recurso === "concha" ? "fibra" : m.userData.recurso, x, z, k });
      if (MECE[tipo]) mecibles.push({ obj: m, amp: MECE[tipo], fase: x * 0.3 + z * 0.2, k: hash(Math.floor(x), Math.floor(z), 16) });
      return m;
    };

    // Charcas: agua, juncos y nenúfares en la orilla, bruma del amanecer y corro de setas si la zona es vieja y fértil
    for (const Cc of ctx.charcas) {
      if (!dentro(Cc.x, Cc.z)) continue;
      const ag = new THREE.Mesh(geoDisco, charcaHelada(Cc, this.fria) ? matCharcaHelada : matCharcaAgua); ag.rotation.x = -Math.PI / 2; ag.scale.setScalar(Cc.R * 0.99); ag.position.set(Cc.x, Cc.nivel, Cc.z); grupo.add(ag);
      for (let i = 0; i < 2; i++) { const nb = new THREE.Mesh(geoDisco, matNieblaCharca); nb.rotation.x = -Math.PI / 2; nb.scale.setScalar(Cc.R * (1.25 - i * 0.35)); nb.position.set(Cc.x, Cc.nivel + 0.5 + i * 0.6, Cc.z); nb.renderOrder = 3; grupo.add(nb); }
      const rr = rng(Math.floor(hash(Cc.a, Cc.b, 97) * 1e9) + 5), nJ = Math.round(6 + Cc.R * 0.5);
      for (let i = 0; i < nJ; i++) { const a = i / nJ * 6.283 + rr() * 0.5, d = Cc.R * (0.74 + rr() * 0.2); poner("juncos", Cc.x + Math.cos(a) * d, Cc.z + Math.sin(a) * d, 0.9 + rr() * 0.5); }
      if (Cc.bioma !== "desierto" && !charcaHelada(Cc, this.fria)) for (let i = 0; i < 3; i++) { const a = rr() * 6.283, d = Cc.R * rr() * 0.55; poner("nenufar", Cc.x + Math.cos(a) * d, Cc.z + Math.sin(a) * d, 1, null, Cc.nivel + 0.02); }
      const ax = Cc.x + Cc.R + 7, az = Cc.z + 3;
      if (etapa(ax, az, this.ano, ctx) >= 4) for (let i = 0; i < 7; i++) poner("seta", ax + Math.cos(i * 0.9) * 2.2, az + Math.sin(i * 0.9) * 2.2, 0.8);
    }
    // Pilas de piedras: marcas de ruta junto a las sendas
    for (const sg of ctx.segs) for (let d = 16; d < sg.len - 10; d += 28) { const [sx, sz] = puntoSenda(sg, d / sg.len), x = sx + 1.8, z = sz + 1.2;
      if (dentro(x, z) && altura(x, z) > 0.6) { const m = pilaPiedras(); poner("pila", x, z, 1, null, null, m); solidos.push({ x, z, r: 0.35 }); } }

    // Vegetación por zonas de 16 m según su etapa de sucesión (agrupada en arboledas)
    for (let zj = 0; zj < 4; zj++) for (let zi = 0; zi < 4; zi++) {
      const zx0 = x0 + zi * 16, zz0 = z0 + zj * 16, mx = zx0 + 8, mz = zz0 + 8, zx = Math.floor(mx / 16), zz = Math.floor(mz / 16);
      const b = biomaBase(mx, mz), hc = altura(mx, mz), st = etapa(mx, mz, this.ano, ctx), f = fertilidad(mx, mz, ctx, b).f;
      const r = rng(Math.floor(hash(zx, zz, 21) * 1e9) + 1), lista = [], A = (t, s = 1) => lista.push([t, s]);
      const activa = f > 0.5 || hash(zx, zz, 88) < 0.58, q = r();
      if (b.wP > 0.5 && hc > -0.5) { A(q < .4 ? "arbolMuerto" : "juncos"); A(r() < .5 ? "juncos" : "nenufar"); if (st >= 3) A("setaBrillante"); if (st >= 4) A("arbusto"); }
      else if (hc < 0.4) { if (hc > -1.5 && q < 0.25) A("coral"); }
      else if (hc < 1.4 || bc.wM > 0.4) { if (q < .55) A(q < .22 ? "palmera" : q < .38 ? "concha" : q < .5 ? "roca" : "columna"); }
      else if (b.wD > 0.5) {
        if (f > 0.4) { if (st >= 1) A("arbusto_seco"); if (st >= 2) A("arbusto"); for (let i = 2; i < st; i++) A("palmera", 0.9 + r() * 0.3); if (!this.fria && st >= 1) A("flores"); }
        else if (q < 0.5) A(q < .26 ? "cristal" : q < .38 ? "rocaArena" : q < .47 ? "arbusto_seco" : "cristalGigante");
      }
      else if (hc > cotaNieve(this.fria) - 8) { if (q < .4) A("roca"); else if (q < .6) A("pino", 0.8); }
      else if (activa) {
        const arb = () => r() < 0.3 ? "pino" : "arbol";
        if (st === 0) { if (q < .3) A("roca"); }
        else if (st === 1) { A("helecho"); if (!this.fria) { A("flores"); A("flores"); } }
        else if (st === 2) { A("arbusto"); A("arbusto"); A("helecho"); if (!this.fria) A("flores"); }
        else if (st === 3) { A(arb(), 0.5); A(arb(), 0.6); A("arbusto"); if (!this.fria) A("flores"); }
        else if (st === 4) { A(arb(), 0.95); A(arb(), 1.1); A(arb(), 0.85); A("arbusto"); A("setaBrillante"); }
        else { A("arbol", 1.5); A(arb(), 1.3); A("arbol", 1.6); A("tronco"); A("setaBrillante"); A("seta"); }
      }
      lista.forEach(([tipo, sc], i) => {
        const x = zx0 + 1 + r() * 14, z = zz0 + 1 + r() * 14, h = altura(x, z), s = sc * (0.85 + r() * 0.35);
        if (Math.hypot(x, z) < 8 || Math.abs(altura(x + 1.5, z + 1) - h) > 2.4) return;
        if (L && Math.hypot(x - L.x, z - L.z) < 15) return;
        for (const Cc of ctx.charcas) if (Math.hypot(x - Cc.x, z - Cc.z) < Cc.R * 0.9 && tipo !== "nenufar" && tipo !== "juncos") return;
        if (ctx.segs.length && distSenda(x, z, ctx.segs) < 2.6) return;
        const Hh = hitoDeCelda(Math.floor(x / HITO), Math.floor(z / HITO)); if (Hh && Math.hypot(x - Hh.x, z - Hh.z) < 9) return;
        if (tipo === "flores") return void poner(tipo, x, z, 1, null, null, parcheFlores(r));
        if (tipo === "tronco") { const m = poner(tipo, x, z, s * 0.8, null, null, troncoCaido()); return; }
        poner(tipo, x, z, s, `${cx},${cz},${zi + zj * 4},${i},${this.ano}`, tipo === "nenufar" ? 0.44 : undefined);
      });
    }
    // Niebla baja (v3): manchas de niebla a ras de suelo en el pantano y en el fondo de cañones y simas
    if (!lejos) { const rn = rng(Math.floor(hash(cx, cz, 43) * 1e9) + 9);
      const mancha = (x, y, z, R) => { const m = new THREE.Mesh(geoDisco, matNieblaBaja); m.rotation.x = -Math.PI / 2; m.rotation.z = rn() * 6.28; m.scale.setScalar(R); m.position.set(x, y, z); m.renderOrder = 4; grupo.add(m); };
      if (bc.wP > 0.5) for (let i = 0; i < 3; i++) mancha(x0 + 8 + rn() * 48, 1.1 + rn() * 0.6, z0 + 8 + rn() * 48, 15 + rn() * 8);
      else for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = x0 + (i + 0.5) * TAM / 3, z = z0 + (j + 0.5) * TAM / 3; if (profundidad(x, z) > 0.75) mancha(x, altura(x, z) + 1.5 + rn(), z, 12 + rn() * 5); } }
    const geos = [];
    if (lejos && decoG.children.length) { const f = fundir(decoG); f.traverse(o => { if (o.isMesh) { geos.push(o.geometry); o.castShadow = false; } }); grupo.add(f); recursos.length = 0; mecibles.length = 0; }
    else grupo.add(decoG);
    this.escena.add(grupo);
    return { cx, cz, grupo, geo, suelo, hierba, geos, solidos, recursos, lugar, mecibles, lejos, sello: this.sello };
  }
  // Coloca el modelo del lugar y su decorado (arcos, columnas, cristales); devuelve los datos del lugar con sus objetos
  colocarLugar(L, grupo, solidos, recursos) {
    const h = altura(L.x, L.z), r = rng(Math.floor(hash(L.cx, L.cz, 61) * 1e9) + 3);
    const obj = crearLugar(L.tipo, L.bioma); obj.position.set(L.x, h, L.z); obj.rotation.y = L.rot; obj.updateMatrix(); grupo.add(obj);
    const aMundo = (v) => v.clone().applyMatrix4(obj.matrix);
    const lugar = { ...L, y: h, obj, radio: obj.userData.radio || 3 };
    let n = 0;
    const poner = (tipo, a, d, o = {}) => {
      const x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d, k = L.id + ":" + (n++);
      if (this.recogidos.has(k)) return;
      const m = o.obj || decoSeguro(tipo, Math.floor(r() * 3)) || (tipo === "arco" ? decoSeguro("ruinaArco") : null); if (!m) return;
      m.position.set(x, altura(x, z) - 0.05, z); m.rotation.y = o.ry ?? r() * 6.28; if (o.s) m.scale.setScalar(o.s); grupo.add(m);
      const sol = o.solido ?? m.userData.solido; if (sol) solidos.push({ x, z, r: sol * (o.s || 1) });
      const rec = o.recurso ?? m.userData.recurso; if (rec) recursos.push({ obj: m, tipo: rec === "concha" ? "fibra" : rec, x, z, k });
    };
    const a0 = r() * 6.28;
    if (L.tipo === "ruina") {
      poner("arco", a0 + 3.14, 9, { ry: -a0 }); for (let i = 0; i < 4; i++) poner("columna", a0 + i * 1.6 + 0.5, 6 + r() * 3, { recurso: "piedra" });
      for (let i = 0; i < 3; i++) poner("cristal", a0 + 1 + i * 2.1, 9 + r() * 3);
      for (const dx of [-2, 2]) { const p = aMundo(new THREE.Vector3(dx, 0, 0)); solidos.push({ x: p.x, z: p.z, r: 0.55 }); }
      const alt = aMundo(obj.userData.altar || new THREE.Vector3(0, 1.6, -1.5)); lugar.altar = alt;
      const rel = crearObjeto("reliquia"); rel.position.copy(alt); grupo.add(rel); lugar.reliquiaObj = rel;
    } else if (L.tipo === "santuario") {
      for (let i = 0; i < 4; i++) poner("columna", a0 + i * 1.57, 7.5);
      poner("arco", a0 + 0.8, 11, { ry: -a0 }); for (let i = 0; i < 3; i++) poner("cristal", a0 + 0.7 + i * 2.1, 6 + r() * 2);
      solidos.push({ x: L.x, z: L.z, r: 1.4 });
    } else if (L.tipo === "campamento") {
      poner("columna", a0, 8, { recurso: "piedra" }); poner("columna", a0 + 2.5, 9, { recurso: "piedra" });
      const f = decoSeguro("hoguera"); if (f) { const p = aMundo(new THREE.Vector3(2.8, 0, 1.2)); f.position.set(p.x, altura(p.x, p.z), p.z); grupo.add(f); lugar.hoguera = f;
        const luz = new THREE.PointLight(0xffa040, 5, 13); luz.position.set(p.x, altura(p.x, p.z) + 1.2, p.z); grupo.add(luz); }
      const figuraTipo = { cartografos: "cartografo", orden: "monje", hijos: "morador" }[L.faccion];
      const fig = crearFigura(figuraTipo); const fp = aMundo(new THREE.Vector3(0.4, 0, 2.4)); fig.position.set(fp.x, altura(fp.x, fp.z), fp.z); fig.rotation.y = L.rot + 3.14; grupo.add(fig);
      for (let i = 0; i < 4; i++) { const an = a0 + 1 + i * 1.3, dd = 6.5 + r() * 3.5, tx = L.x + Math.cos(an) * dd, tz = L.z + Math.sin(an) * dd, t = i === 3 ? troncoCaido() : tocon(); // tocones y un tronco talado: alguien acampó aquí
        t.position.set(tx, altura(tx, tz) - 0.03, tz); t.rotation.y = r() * 6.28; grupo.add(t); solidos.push({ x: tx, z: tz, r: 0.4 }); }
      lugar.figura = fig; lugar.figuraPos = fp; solidos.push({ x: fp.x, z: fp.z, r: 0.5 }); const tp = aMundo(new THREE.Vector3(-1.2, 0, 0)); solidos.push({ x: tp.x, z: tp.z, r: 1.3 });
    } else { // cueva: cristales y esencia sueltos por la entrada
      const ent = aMundo(new THREE.Vector3(0, 0, 1.5));
      for (let i = 0; i < 4; i++) { const c = crearObjeto("cristal"); poner("cristal", a0 + i * 1.57, 5 + r() * 2, { obj: c, recurso: "cristal", solido: 0.5, s: 1.3 }); }
      for (let i = 0; i < 2; i++) poner("setaBrillante", a0 + 0.8 + i * 3, 4.5 + r() * 2, { recurso: "esencia" });
      for (let i = 0; i < 2; i++) poner("roca", a0 + 2 + i * 2.4, 9);
      solidos.push({ x: L.x, z: L.z, r: 3.4 }); lugar.entrada = ent;
    }
    return lugar;
  }
  // Altura del suelo DIBUJADO bajo un punto (rayo hacia abajo contra la malla del trozo). La fórmula `altura` es más fina que la malla
  // y en las laderas no coinciden: quien pisa la fórmula flota o se hunde y su sombra queda separada de los pies.
  sueloMalla(x, z) {
    const ch = this.chunks.get(this.clave(Math.floor(x / TAM), Math.floor(z / TAM)));
    if (ch) { _rayo.set(_o.set(x, 600, z), _abajo); const h = _rayo.intersectObject(ch.suelo, false); if (h.length) return h[0].point.y; }
    return altura(x, z);
  }
  // Altura del hielo bajo un punto si hay una charca helada (o null): sobre él se anda
  hielo(x, z) { const C = charcaDe(Math.floor(x / 120), Math.floor(z / 120)); return charcaHelada(C, this.fria) && Math.hypot(x - C.x, z - C.z) < C.R * 0.97 ? C.nivel + 0.03 : null; }
  *solidosCerca(x, z) {
    const cx = Math.floor(x / TAM), cz = Math.floor(z / TAM);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const ch = this.chunks.get(this.clave(cx + dx, cz + dz)); if (ch) yield* ch.solidos; }
    for (const v of this.hitos.values()) if (Math.abs(v.H.x - x) < 40 && Math.abs(v.H.z - z) < 40) yield* v.solidos;
  }
  *recursosCerca(x, z) {
    const cx = Math.floor(x / TAM), cz = Math.floor(z / TAM);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const ch = this.chunks.get(this.clave(cx + dx, cz + dz)); if (ch) yield* ch.recursos; }
  }
  lugaresCargados() { const r = []; for (const ch of this.chunks.values()) if (ch.lugar) r.push(ch.lugar); return r; }
}
