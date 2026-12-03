// Modelos GLB subidos por el usuario (../subidos/modelo-<nombre>.glb): carga, recoloreado con la paleta de la referencia,
// escala y apoyo en el suelo, sombreado plano y contorno del juego. Lo que no cargue se queda en procedural (ver modelos.js).
import * as THREE from "/juegos/_vendor/three.module.min.js";
import { GLTFLoader } from "/juegos/_vendor/GLTFLoader.js";
import { clone as clonarConHuesos } from "/juegos/_vendor/SkeletonUtils.js";

const TINTA = 0x1b2135; // contorno azul noche (ESTILO.md)

// ---------------------------------------------------------------- color
const _c = new THREE.Color(), _hsl = { h: 0, s: 0, l: 0 };
// Devuelve una función (r,g,b en 0..255) → [r,g,b] que trabaja en HSL: f({h,s,l}) modifica el objeto (h en grados).
const enHSL = (f) => (r, g, b) => {
  _c.setRGB(r / 255, g / 255, b / 255).getHSL(_hsl); const o = { h: _hsl.h * 360, s: _hsl.s, l: _hsl.l }; f(o);
  _c.setHSL((((o.h % 360) + 360) % 360) / 360, Math.min(1, Math.max(0, o.s)), Math.min(1, Math.max(0, o.l)));
  return [_c.r * 255, _c.g * 255, _c.b * 255];
};
// Recolorea la textura de color de un material píxel a píxel (los GLB traen el color en textura, no en el material).
function recolorearTextura(tex, fn) {
  const img = tex.image, w = img.width, h = img.height, cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const [r, g, b] = fn(p[i], p[i + 1], p[i + 2]); p[i] = r; p[i + 1] = g; p[i + 2] = b; }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.offset.copy(tex.offset); t.repeat.copy(tex.repeat); t.channel = tex.channel; t.needsUpdate = true; return t;
}
// Musgo en las caras que miran hacia arriba (piedra de ruina): mezcla de color en el sombreador, sin geometría nueva.
function conMusgo(m, color = 0x6f9a4a, fuerza = 0.6) {
  const c = new THREE.Color(color);
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      { vec3 nMundo = inverseTransformDirection( normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), viewMatrix ); // normal de la cara (el sombreado plano no trae vNormal)
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)}), smoothstep( 0.7, 0.95, nMundo.y ) * ${fuerza.toFixed(2)} ); }`);
  };
  m.customProgramCacheKey = () => "musgo" + color + fuerza; return m;
}

// ---------------------------------------------------------------- contorno (casco invertido)
const contornos = new Map();
export function matContorno(grosor) {
  const k = grosor.toPrecision(3);
  if (!contornos.has(k)) {
    const m = new THREE.MeshBasicMaterial({ color: TINTA, side: THREE.BackSide });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n  transformed += normalize(normal) * ${Number(k).toExponential(4)};`); };
    m.customProgramCacheKey = () => "contorno" + k; contornos.set(k, m);
  }
  return contornos.get(k);
}
// Misma malla con las normales promediadas por posición, para que el casco no se abra en las aristas vivas.
const geoContorno = new Map();
export function geometriaContorno(g) {
  if (geoContorno.has(g)) return geoContorno.get(g);
  const c = g.clone(), pos = g.attributes.position, nor = g.attributes.normal, suma = new Map(), k = (i) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
  for (let i = 0; i < pos.count; i++) { const v = suma.get(k(i)) || [0, 0, 0]; v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i); suma.set(k(i), v); }
  const n = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const v = suma.get(k(i)), l = Math.hypot(v[0], v[1], v[2]) || 1; n[i * 3] = v[0] / l; n[i * 3 + 1] = v[1] / l; n[i * 3 + 2] = v[2] / l; }
  c.setAttribute("normal", new THREE.BufferAttribute(n, 3)); geoContorno.set(g, c); return c;
}
// Añade el casco a cada malla de «raiz». grosor en metros del mundo; escalaMundo = metros por unidad del modelo ya escalado.
export function ponerContorno(raiz, grosor) {
  raiz.updateMatrixWorld(true);
  const mallas = []; raiz.traverse(o => { if (o.isMesh && !o.userData.contorno && !o.userData.sinContorno) mallas.push(o); });
  for (const m of mallas) {
    let esc = new THREE.Vector3().setFromMatrixScale(m.matrixWorld).x || 1;
    if (m.isSkinnedMesh) { // con huesos, la escala real la pone el esqueleto: se mide comparando la malla deformada con la geometría
      if (!m.boundingBox) m.computeBoundingBox(); m.geometry.computeBoundingBox();
      const a = m.boundingBox.getSize(new THREE.Vector3()), b = m.geometry.boundingBox.getSize(new THREE.Vector3());
      esc *= Math.max(a.x, a.y, a.z) / (Math.max(b.x, b.y, b.z) || 1);
    }
    const mc = matContorno(grosor / esc);
    let c;
    if (m.isSkinnedMesh) { c = new THREE.SkinnedMesh(geometriaContorno(m.geometry), mc); c.bind(m.skeleton, m.bindMatrix); if (!m.boundingBox) m.computeBoundingBox(); if (!m.boundingSphere) m.computeBoundingSphere(); c.boundingBox = m.boundingBox; c.boundingSphere = m.boundingSphere; }
    else c = new THREE.Mesh(geometriaContorno(m.geometry), mc);
    c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); c.frustumCulled = false; c.userData.contorno = true; c.castShadow = false;
    m.parent.add(c);
  }
}

// ---------------------------------------------------------------- catálogo
// alto: metros de alto en el juego (o ancho: metros de ancho); suelo: true = base en y=0, false = centrado en el origen;
// giroY: para que mire a +Z; quitar: mallas que sobran; contorno: grosor en m (0 = sin contorno); recolor(mat, malla): pinta el material.
const piedraRuina = enHSL(o => { o.h = 200; o.s = 0.1; o.l = 0.38 + o.l * 0.5; }); // gris azulado de ruina
const emisivo = (m, color, k) => { m.emissive = new THREE.Color(color); m.emissiveIntensity = k; m.emissiveMap = m.map; };
export const MODELOS = {
  explorador: { alto: 1.8, contorno: 0.011, plano: false },
  fatuo: { alto: 0.7, suelo: false, contorno: 0.018, recolor: (m) => { m.map = recolorearTextura(m.map, enHSL(o => { o.h = 178; o.s = 0.55; o.l = 0.45 + o.l * 0.5; })); emisivo(m, 0x58e0d8, 0.9); } },
  cangrejo: { ancho: 1.5, contorno: 0.012, quitar: /AOFLoor/, recolor: (m) => { m.map = recolorearTextura(m.map, enHSL(o => { if (o.l > 0.45) { o.h = 190; o.s = 0.08; o.l = 0.35 + o.l * 0.45; } else { o.h = 18; o.s = 0.3; o.l = 0.16 + o.l * 0.7; } /* lomo claro → piedra; patas y pinza oscuras → pardo rojizo */ })); } },
  guardian: { alto: 3.4, contorno: 0.025, recolor: (m) => {
    if (/Emission/.test(m.name)) { const f = enHSL(o => { o.h = 200; o.s = 0.75; o.l = Math.min(0.9, o.l * 1.1); }); m.map = recolorearTextura(m.map, f); if (m.emissiveMap) m.emissiveMap = m.map; m.emissive = new THREE.Color(0x66c8ff); m.emissiveIntensity = 1.4; }
    else { m.map = recolorearTextura(m.map, (r, g, b) => (r > g && r > b * 1.1 && r > 120) ? enHSL(o => { o.h = 200; o.s = 0.8; })(r, g, b) : enHSL(o => { o.h = 120; o.s = 0.12; o.l = 0.36 + o.l * 0.5; })(r, g, b)); conMusgo(m, 0x6f9a4a, 0.7); } } },
  monje: { alto: 1.75, contorno: 0.012, recolor: (m) => { m.map = recolorearTextura(m.map, enHSL(o => { if (o.h > 5 && o.h < 50 && o.l < 0.36) { o.h = 208; o.s = 0.24; o.l = 0.2 + o.l * 1.1; } })); } },
  reliquia: { alto: 0.9, suelo: false, contorno: 0.01, recolor: (m) => {
    if (/Center_Disc/.test(m.name)) { m.map = recolorearTextura(m.map, enHSL(o => { o.h = 200; o.s = 0.8; o.l = 0.35 + o.l * 0.5; })); emisivo(m, 0x6cc8ff, 1.3); }
    else { m.map = recolorearTextura(m.map, enHSL(o => { if (o.h > 30 && o.h < 70 && o.s > 0.3) { o.h = 42; o.s = 0.45; o.l *= 0.9; } else { o.h = 190; o.s = 0.1; o.l = 0.36 + o.l * 0.5; } })); m.metalness = 0; m.roughness = 0.9; conMusgo(m, 0x6f9a4a, 0.5); } } },
  "gema-luz": { alto: 0.34, suelo: false, contorno: 0.006, recolor: (m) => { m.map = recolorearTextura(m.map, enHSL(o => { o.h = 50; o.s = 0.95; o.l = 0.55 + o.l * 0.4; })); emisivo(m, 0xffe070, 1.2); } },
  arco: { alto: 4.2, contorno: 0.03, recolor: (m) => { m.map = recolorearTextura(m.map, piedraRuina); conMusgo(m); } },
  columna: { alto: 4.6, contorno: 0.03, recolor: (m) => { m.map = recolorearTextura(m.map, enHSL(o => { o.h = 200; o.s = 0.1; o.l = 0.38 + o.l * 0.9; })); m.normalMap = null; conMusgo(m); } },
  cristal: { alto: 1.4, contorno: 0.015, recolor: (m) => { m.map = recolorearTextura(m.map, enHSL(o => { o.h = 202; o.s = 0.45; o.l = 0.72 + o.l * 0.27; })); emisivo(m, 0xbfe8ff, 0.4); } },
  cartografo: { alto: 1.95, contorno: 0, recolor: (m, malla) => {
    if (!m.userData.hecho) { m.userData.hecho = true; m.map = recolorearTextura(m.map, enHSL(o => { if (o.h > 35 && o.h < 65 && o.s > 0.5 && o.l > 0.4) return; o.h = 38; o.s = Math.min(0.5, o.s * 0.7 + 0.12); o.l = 0.16 + o.l * 0.95; })); } } },
};

// ---------------------------------------------------------------- carga
const fuentes = {}; // nombre → { escena, clips, escala, desplazamiento, conHuesos }
let promesa;
export function precargarGLB(onProgreso, nombres = Object.keys(MODELOS)) {
  if (promesa) return promesa;
  let hechos = 0; const cargador = new GLTFLoader();
  const uno = (n) => new Promise(ok => cargador.load(`../subidos/modelo-${n}.glb`, g => { try { preparar(n, g); } catch (e) { console.warn("modelo " + n + " no se pudo preparar: " + e.message); } ok(); }, undefined, () => ok()))
    .then(() => { hechos++; if (onProgreso) onProgreso(hechos / nombres.length); });
  return promesa = Promise.all(nombres.map(uno));
}
export const hayGLB = (n) => !!fuentes[n];

function preparar(nombre, gltf) {
  const cfg = MODELOS[nombre], escena = gltf.scene, mallas = [];
  escena.traverse(o => { if (o.isMesh) mallas.push(o); });
  for (const m of mallas) if (cfg.quitar && cfg.quitar.test(m.name)) { m.parent.remove(m); mallas.splice(mallas.indexOf(m), 1); }
  const vistos = new Map();
  for (const m of mallas) {
    if (!vistos.has(m.material)) {
      const mat = m.material;
      if (cfg.recolor && mat.map) cfg.recolor(mat, m);
      if (cfg.plano !== false) mat.flatShading = true;
      if (mat.metalness > 0.5 && !mat.metalnessMap) mat.metalness = 0.3;
      mat.needsUpdate = true; vistos.set(mat, true);
    }
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
  }
  // caja en reposo (con huesos, la malla ya deformada)
  escena.updateMatrixWorld(true);
  const caja = new THREE.Box3();
  for (const m of mallas) { let b; if (m.isSkinnedMesh) { m.computeBoundingBox(); b = m.boundingBox.clone(); } else { m.geometry.computeBoundingBox(); b = m.geometry.boundingBox.clone(); } caja.union(b.applyMatrix4(m.matrixWorld)); }
  const t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
  const escala = cfg.ancho ? cfg.ancho / Math.max(t.x, t.z) : cfg.alto / t.y;
  fuentes[nombre] = { escena, clips: gltf.animations, escala, conHuesos: mallas.some(m => m.isSkinnedMesh),
    desplazamiento: new THREE.Vector3(-c.x * escala, (cfg.suelo === false ? -c.y : -caja.min.y) * escala, -c.z * escala), tam: t.multiplyScalar(escala) };
}

// Devuelve { obj, clips, huesos, tam } con el modelo ya escalado, apoyado y con contorno; null si no hay GLB.
export function instanciar(nombre) {
  const f = fuentes[nombre]; if (!f) return null;
  const cfg = MODELOS[nombre], modelo = f.conHuesos ? clonarConHuesos(f.escena) : f.escena.clone(true);
  modelo.scale.multiplyScalar(f.escala); modelo.position.copy(f.desplazamiento);
  const obj = new THREE.Group(); obj.add(modelo); if (cfg.giroY) obj.rotation.y = cfg.giroY;
  if (cfg.contorno) ponerContorno(obj, cfg.contorno);
  const huesos = {}; modelo.traverse(o => { if (o.isBone) huesos[o.name] = o; });
  const raiz = new THREE.Group(); raiz.add(obj); raiz.name = nombre;
  return { obj: raiz, modelo, clips: f.clips, huesos, tam: f.tam.clone() };
}
