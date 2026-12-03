// Laboratorio: referencia (recorte del atlas / hoja) frente al modelo por código, con notas en directo y visor 3D.
import * as THREE from "/juegos/_vendor/three.module.min.js";
import { crearEnemigo, crearLugar, crearObjeto, crearFigura, deco, precargarModelos, animarHumano } from "./modelos.js";
import { crearHeroeGLB, ESTADOS_GLB, ORIGEN } from "./heroe_glb.js";

await precargarModelos(); // GLB subidos (recoloreados); lo que no cargue sale en procedural
const animH = (obj, a, t, x = {}) => obj.userData.heroe ? obj.userData.heroe.animar(a, t, x) : animarHumano(obj, a, t, x);

const HOJA = "/files/80beea83-3045-487e-8edc-d8cae1c47e97/sheet.webp";
const S = "../subidos/";
// ref: [imagen, atlas json o null, nº de frame o rectángulo]; vista: frente | perfilIzq | tres | heroe
// sinNota: solo se comprueba la integración (GLB tal cual)
const E = "atlas-enemigos", R = "atlas-ruinas", O = "atlas-objetos", F = "atlas-facciones";
const ref = (a, n) => [S + a + ".png", a, n];
const ELEMENTOS = [
  { n: "explorador", ref: [HOJA, null, [20, 165, 280, 400]], vista: "heroe", crear: () => crearHeroeGLB(), humano: true, sinNota: true },
  { n: "fatuo", ref: ref(E, 1), vista: "frente", crear: () => crearEnemigo("fatuo") },
  { n: "acechador", ref: ref(E, 2), vista: "tres", crear: () => crearEnemigo("acechador") },
  { n: "escarabajo", ref: ref(E, 3), vista: "perfilIzq", crear: () => crearEnemigo("escarabajo") },
  { n: "sombra", ref: ref(E, 6), vista: "frente", crear: () => crearEnemigo("sombra") },
  { n: "cangrejo", ref: ref(E, 8), vista: "tres", crear: () => crearEnemigo("cangrejo") },
  { n: "guardian", ref: ref(E, 10), vista: "frente", crear: () => crearEnemigo("guardian") },
  { n: "cartografo", ref: ref(F, 4), vista: "frente", crear: () => crearFigura("cartografo"), figura: true },
  { n: "monje", ref: ref(F, 5), vista: "frente", crear: () => crearFigura("monje"), figura: true },
  { n: "morador", ref: ref(F, 6), vista: "frente", crear: () => crearFigura("morador"), figura: true },
  { n: "reliquia", ref: ref(O, 3), vista: "frente", crear: () => crearObjeto("reliquia"), objeto: true },
  { n: "gema-luz", ref: ref(O, 5), vista: "frente", crear: () => crearObjeto("gema-luz"), objeto: true },
  { n: "santuario", ref: ref(R, 1), vista: "tres", crear: () => crearLugar("santuario"), lugar: true },
  { n: "templo", ref: ref(R, 2), vista: "tres", crear: () => crearLugar("ruina"), lugar: true },
  { n: "arco", ref: ref(R, 4), vista: "tres", crear: () => deco("arco"), fijo: true },
  { n: "columna", ref: ref(R, 3), vista: "tres", crear: () => deco("columna"), fijo: true },
  { n: "campamento", ref: ref(R, 6), vista: "tres", crear: () => crearLugar("campamento"), lugar: true },
  { n: "cueva", ref: ref(R, 7), vista: "tres", crear: () => crearLugar("cueva"), lugar: true },
  { n: "isla-flotante", ref: ref(R, 8), vista: "tres", crear: () => deco("isla-flotante", 1), fijo: true },
  { n: "cristal", ref: ref("atlas-decorado-desierto", 1), vista: "frente", crear: () => deco("cristal"), fijo: true },
];
// Anima cualquier elemento: enemigos anim(t, estado); lugares anim(t, activo); objetos y figuras anim(t)
const animar = (el, obj, t, a) => { if (el.humano) return; const f = obj.userData.anim; if (!f) return; if (el.lugar) f(t, a === "activo"); else if (el.objeto || el.figura) f(t); else f(t, a); };
const qs = new URLSearchParams(location.search);
if (qs.get("propuesta") === "braceo") window.braceoPropuesto = true; // vista previa de una propuesta aún sin aprobar
const soloUno = qs.get("elemento");
const lista = soloUno ? ELEMENTOS.filter(e => e.n === soloUno) : ELEMENTOS;

function escenaBase(fondo = 0xe8e2d6) {
  const esc = new THREE.Scene(); esc.background = new THREE.Color(fondo);
  esc.add(new THREE.HemisphereLight(0xcfe4f0, 0x6a5a40, 1.2));
  const sol = new THREE.DirectionalLight(0xffe0b0, 2.6); sol.position.set(3, 7, 9); sol.castShadow = true; sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.03;
  sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); esc.add(sol);
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(6, 32), new THREE.ShadowMaterial({ opacity: 0.25 })); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; esc.add(suelo);
  return esc;
}
function encuadreInicial(obj, vista, aspecto) {
  const caja = new THREE.Box3().setFromObject(obj), c = caja.getCenter(new THREE.Vector3()), t = caja.getSize(new THREE.Vector3());
  const dir = vista === "perfilIzq" ? new THREE.Vector3(1, 0.12, 0.08) : vista === "tres" ? new THREE.Vector3(0.7, 0.35, 1) : vista === "heroe" ? new THREE.Vector3(0.42, 0.06, 1) : new THREE.Vector3(0.06, 0.08, 1);
  const fov = 30, alto = Math.max(t.y, Math.max(t.x, t.z) / aspect(aspecto)) * 1.12;
  const d = alto / 2 / Math.tan(fov / 2 * Math.PI / 180) + Math.max(t.x, t.z) / 2;
  return { posicion: c.clone().add(dir.normalize().multiplyScalar(d)).toArray(), objetivo: c.toArray(), fov };
}
const aspect = (a) => a;

// ---------------------------------------------------------------- VISOR
if (qs.get("visor") === "1" && soloUno) {
  document.body.classList.add("visor");
  const el = ELEMENTOS.find(e => e.n === soloUno);
  const cv = document.getElementById("cv");
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping;
  const esc = escenaBase(0xd8d2c6), obj = el.crear(); obj.traverse(o => { if (o.isMesh && !o.userData.contorno) o.castShadow = true; }); esc.add(obj);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  const esGLB = !!(obj.userData.heroe && obj.userData.heroe.esGLB);
  const anims = esGLB ? ESTADOS_GLB : el.humano ? ["reposo", "andar", "correr", "saltar", "caer", "golpe", "rodar"] : el.lugar ? ["normal", "activo"] : (el.objeto || el.figura || el.fijo) ? ["reposo"] : ["quieto", "mover", "atacar"];
  const sel = document.getElementById("anim"); anims.forEach(a => sel.add(new Option(esGLB ? `${a} (${ORIGEN[a] || "por código"})` : a, a)));
  const ini = encuadreInicial(obj, el.vista, 1);
  const objetivo = new THREE.Vector3(); let t0 = performance.now();
  function aplicar(e) { cam.position.fromArray(e.posicion); objetivo.fromArray(e.objetivo); cam.fov = e.fov; cam.updateProjectionMatrix(); cam.lookAt(objetivo);
    if (e.animacion) sel.value = e.animacion; if (e.t != null) t0 = performance.now() - e.t * 1000; }
  aplicar(ini);
  try { if (qs.get("cam")) aplicar(JSON.parse(qs.get("cam"))); } catch (e) { console.warn("cam inválida"); }
  document.getElementById("bPose").onclick = () => aplicar({ ...ini, animacion: anims[0], t: 0 });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  let arr = null;
  cv.addEventListener("pointerdown", e => { arr = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointerup", () => arr = null);
  const toques = new Map(); let pell = 0;
  cv.addEventListener("touchstart", e => { for (const t of e.changedTouches) toques.set(t.identifier, t); if (toques.size === 2) { const [a, b] = [...toques.values()]; pell = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } }, { passive: true });
  cv.addEventListener("touchend", e => { for (const t of e.changedTouches) toques.delete(t.identifier); }, { passive: true });
  function girar(dx, dy) {
    const off = cam.position.clone().sub(objetivo), sph = new THREE.Spherical().setFromVector3(off);
    sph.theta -= dx * 0.008; sph.phi = Math.min(Math.PI - 0.05, Math.max(0.05, sph.phi - dy * 0.008));
    cam.position.copy(objetivo).add(new THREE.Vector3().setFromSpherical(sph)); cam.lookAt(objetivo);
  }
  function desplazar(dx, dy) {
    const d = cam.position.distanceTo(objetivo), k = d * Math.tan(cam.fov / 2 * Math.PI / 180) * 2 / cv.clientHeight;
    const der = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0), arr_ = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    const m = der.multiplyScalar(-dx * k).add(arr_.multiplyScalar(dy * k)); cam.position.add(m); objetivo.add(m);
  }
  cv.addEventListener("pointermove", e => {
    if (!arr || e.pointerType === "touch" && toques.size > 1) return;
    const dx = e.clientX - arr.x, dy = e.clientY - arr.y; arr.x = e.clientX; arr.y = e.clientY;
    arr.pan ? desplazar(dx, dy) : girar(dx, dy);
  });
  cv.addEventListener("touchmove", e => {
    if (e.touches.length !== 2) return; const [a, b] = e.touches; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
    if (pell) zoom((pell - d) * 0.01, mx, my); pell = d;
  }, { passive: true });
  function zoom(delta, mx, my) {
    const f = Math.exp(delta * 0.5), d = cam.position.distanceTo(objetivo), nd = Math.min(40, Math.max(0.4, d * f));
    // hacia el cursor: mueve el objetivo hacia el punto bajo el ratón
    const ndc = new THREE.Vector2(mx / cv.clientWidth * 2 - 1, -(my / cv.clientHeight) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, cam);
    const plano = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()).negate(), objetivo);
    const p = new THREE.Vector3(); if (ray.ray.intersectPlane(plano, p)) { const s = 1 - nd / d; objetivo.addScaledVector(p.sub(objetivo), s); }
    const dir = cam.position.clone().sub(objetivo).normalize(); cam.position.copy(objetivo).addScaledVector(dir, nd); cam.lookAt(objetivo);
  }
  cv.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.sign(e.deltaY) * 0.25, e.clientX, e.clientY); }, { passive: false });
  const tiempo = () => (performance.now() - t0) / 1000;
  function render() {
    const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const t = typeof window.__tFijo === "number" ? window.__tFijo : tiempo(), a = sel.value; // __tFijo: instante fijado desde una prueba
    if (el.humano && typeof window.__pr === "number") animH(obj, a, t, { progreso: window.__pr }); // progreso fijado desde una prueba
    else if (el.humano) animH(obj, a, t, a === "golpe" || a === "destello" ? { progreso: (t % 0.6) / 0.6 } : a === "rodar" ? { progreso: (t % 0.8) / 0.8 } : ["interactuar", "dano", "muerte", "victoria"].includes(a) ? { progreso: Math.min(1, (t % 2.4) / 1.0) } : {});
    else animar(el, obj, t, a);
    if (document.getElementById("girar").checked) girar(0.6, 0);
    r.render(esc, cam);
  }
  (function bucle() { requestAnimationFrame(bucle); render(); })();
  window.visorEncuadre = () => ({ posicion: cam.position.toArray(), objetivo: objetivo.toArray(), fov: cam.fov, animacion: sel.value || null, t: tiempo() });
  window.visorObjeto = obj;
  window.visorCaptura = () => { render(); return cv.toDataURL("image/png"); };
  window.labListo = true;
} else {
  // ---------------------------------------------------------------- REJILLA
  const W = 330, H = 400, DPR = Math.min(2, devicePixelRatio);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(DPR); r.setSize(W, H);
  r.shadowMap.enabled = true; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping;
  const atlas = {}, imgs = {};
  const cargarImg = (u) => imgs[u] || (imgs[u] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; }));
  const cargarJson = (n) => atlas[n] || (atlas[n] = fetch(S + n + ".json").then(r => r.ok ? r.json() : null).catch(() => null));
  const tarjetas = {};
  for (const el of lista) {
    const t = document.createElement("div"); t.className = "tarjeta";
    t.innerHTML = `<div class="pares"><canvas class="ref"></canvas><canvas class="cod"></canvas></div><div class="etq"><span>referencia</span><span>por código</span></div>
      <div class="pie"><div class="nombre">${el.n}</div><div class="hist"></div><div class="nota sin">–</div></div><div class="dif"></div>`;
    document.getElementById("rejilla").appendChild(t); tarjetas[el.n] = t;
    for (const c of t.querySelectorAll("canvas")) { c.width = W * DPR; c.height = H * DPR; }
  }
  function pintarFondo(x) { x.fillStyle = "#e8e2d6"; x.fillRect(0, 0, W * DPR, H * DPR); }
  async function pintarReferencias() {
    for (const el of lista) {
      const [url, json, fr] = el.ref, img = await cargarImg(url), x = tarjetas[el.n].querySelector(".ref").getContext("2d"); pintarFondo(x);
      if (!img) { x.fillStyle = "#a09080"; x.font = `${16 * DPR}px sans-serif`; x.fillText("sin referencia", 20 * DPR, 40 * DPR); continue; }
      let rc = fr; if (json) { const j = await cargarJson(json); const f = j && j.frames.find(f => f.n === fr); if (!f) continue; rc = [f.x, f.y, f.w, f.h]; }
      const s = Math.min(W * 0.9 / rc[2], H * 0.9 / rc[3]) * DPR, w = rc[2] * s, h = rc[3] * s;
      x.imageSmoothingQuality = "high"; x.drawImage(img, rc[0], rc[1], rc[2], rc[3], (W * DPR - w) / 2, (H * DPR - h) / 2, w, h);
    }
  }
  function pintarModelos() {
    for (const el of lista) {
      if (!el.obj) { el.obj = el.crear(); el.obj.traverse(o => { if (o.isMesh && !o.userData.contorno) o.castShadow = true; }); }
      const esc = escenaBase(), obj = el.obj; esc.add(obj);
      if (el.humano) animH(obj, "reposo", 0); else animar(el, obj, 0.3, "quieto");
      const e = encuadreInicial(obj, el.vista, W / H), cam = new THREE.PerspectiveCamera(e.fov, W / H, 0.05, 200);
      cam.position.fromArray(e.posicion); cam.lookAt(new THREE.Vector3().fromArray(e.objetivo));
      r.render(esc, cam); const x = tarjetas[el.n].querySelector(".cod").getContext("2d"); x.drawImage(r.domElement, 0, 0);
    }
  }
  async function leerNotas() {
    let N = null; try { N = await (await fetch("NOTAS.json?" + Date.now())).json(); } catch (e) {}
    const notas = [];
    for (const el of lista) {
      const t = tarjetas[el.n], v = N && N.elementos && N.elementos[el.n];
      if (el.sinNota) { const n = t.querySelector(".nota"); n.textContent = "GLB"; n.className = "nota sin"; n.title = "GLB tal cual: no se puntúa el parecido, solo la integración"; t.querySelector(".dif").textContent = (v && v.length && v[v.length - 1].diferencias) || "Modelo GLB subido, usado tal cual: no se puntúa el parecido."; continue; }
      if (!v || !v.length) continue;
      // si las vueltas llevan versión, la nota es la mejor de la última versión (el modelo puede haber cambiado entre versiones)
      const ult = v[v.length - 1], deAhora = ult.version ? v.filter(x => x.version === ult.version) : v, mejor = Math.max(...deAhora.map(x => x.nota)); notas.push(mejor);
      const n = t.querySelector(".nota"); n.textContent = mejor; n.className = "nota " + (mejor < 5 ? "roja" : mejor < 7 ? "ambar" : "verde");
      t.querySelector(".hist").textContent = v.map(x => x.nota).join(" → ");
      t.querySelector(".dif").textContent = ult.diferencias || "";
    }
    const m = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1).replace(".", ",") : "–";
    document.getElementById("media").textContent = `Nota media ${m} · objetivo ${N ? N.objetivo : 5}`;
  }
  await pintarReferencias(); pintarModelos(); await leerNotas(); window.labListo = true;
  setInterval(async () => { await leerNotas(); pintarModelos(); }, 10000);
}
