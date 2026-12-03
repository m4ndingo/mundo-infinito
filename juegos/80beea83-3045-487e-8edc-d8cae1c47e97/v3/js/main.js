// Mundo Infinito II — juego principal (Three.js r170)
import * as THREE from "/juegos/_vendor/three.module.min.js";
import { crearEnemigo, ENEMIGOS, JEFES, mat, crearObjeto, precargarModelos, tintarFollaje, limpiarCacheDeco } from "./modelos.js";
import { crearHeroeGLB } from "./heroe_glb.js";
import { Mundo, altura, bioma, BIOMAS, TAM, CELDA, lugarDeCelda, lugaresCerca, agua, profundidad, hitosCerca, etapa, ETAPAS, charcaDe, matNieblaCharca, cotaNieve, aguaYSendas, matHierba, charcaHelada, COTA_HIELO } from "./mundo.js";
import { uAgua } from "./shaders/agua.js";
import { crearPost } from "./post.js";
import { matNieblaBaja } from "./mundo.js";
// Niebla por altura (v3): la niebla de distancia pierde fuerza por encima de unos 40 m, así las cumbres nevadas asoman sobre ella.
// Se cambia el trozo de sombreador de niebla de Three para todos los materiales (antes de que se compile ninguno).
THREE.ShaderChunk.fog_pars_vertex = "#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying float vFogAlto;\n#endif";
THREE.ShaderChunk.fog_vertex = "#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogAlto = ( transpose( mat3( viewMatrix ) ) * mvPosition.xyz ).y + cameraPosition.y;\n#endif";
THREE.ShaderChunk.fog_pars_fragment += "\n#ifdef USE_FOG\n\tvarying float vFogAlto;\n#endif";
THREE.ShaderChunk.fog_fragment = "#ifdef USE_FOG\n\t#ifdef FOG_EXP2\n\t\tfloat fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );\n\t#else\n\t\tfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth );\n\t#endif\n\tfogFactor *= mix( 1.0, 0.22, smoothstep( 38.0, 92.0, vFogAlto ) );\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif";
import { crearAmbiente } from "./ambiente.js";
import { Audio } from "./audio.js";
import { icono, NOMBRES } from "./iconos.js";

const $ = (id) => document.getElementById(id);
const KEY_ART = "/files/80beea83-3045-487e-8edc-d8cae1c47e97/key_art.webp";
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const audio = new Audio();

// ------------------------------------------------------------ RENDER
const canvas = $("juego");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
const escena = new THREE.Scene();
const NIEBLA = new THREE.Color(0xdcd2b4);
escena.fog = new THREE.Fog(NIEBLA, 80, 380); escena.background = NIEBLA.clone();
const camara = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 1600);
const post = crearPost(renderer);
addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); post.tamano(); camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); });

const hemi = new THREE.HemisphereLight(0xa9c8ff, 0x5a5044, 1.1); escena.add(hemi); // v3: relleno azul frío desde el cielo
const sol = new THREE.DirectionalLight(0xffe0b0, 2.6); sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 260 }); sol.shadow.radius = 3; // v3: sombras largas: más zona cubierta
sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.015; /* menos margen: con más, la sombra se despegaba de los pies */ escena.add(sol, sol.target);
// Luz de la gema: sigue al jugador de noche y en cuevas
const luzJugador = new THREE.PointLight(0xffe9a0, 0, 16); escena.add(luzJugador);

// Cielo: panorama subido (fondo-cielo) o degradado por código
const cieloMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
const cielo = new THREE.Mesh(new THREE.CylinderGeometry(1000, 1000, 1, 48, 1, true), cieloMat); cielo.renderOrder = -2;
const cupula = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 12), new THREE.MeshBasicMaterial({ color: 0x84a4aa, side: THREE.BackSide, fog: false, depthWrite: false })); cupula.renderOrder = -3;
escena.add(cupula, cielo);
function texturaCieloCodigo() {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 512; const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, "#84a4aa"); g.addColorStop(0.65, "#f0dcb0"); g.addColorStop(1, "#e9cd9b");
  x.fillStyle = g; x.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 60; i++) { const px = (i * 173) % 2048, w = 60 + (i * 37) % 120; x.fillStyle = i % 2 ? "rgba(105,120,130,.55)" : "rgba(90,110,120,.5)";
    x.beginPath(); x.moveTo(px - w, 470); x.lineTo(px, 470 - w * 0.45); x.lineTo(px + w, 470); x.fill(); }
  for (let i = 0; i < 14; i++) { const px = (i * 311) % 2048, py = 60 + (i * 53) % 220; x.fillStyle = "rgba(250,240,225,.9)";
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + 50, py - 18); x.lineTo(px + 130, py - 6); x.lineTo(px + 160, py + 10); x.lineTo(px + 20, py + 12); x.fill();
    x.fillStyle = "rgba(170,160,200,.8)"; x.beginPath(); x.moveTo(px + 20, py + 12); x.lineTo(px + 160, py + 10); x.lineTo(px + 90, py + 2); x.fill(); }
  return c;
}
function aplicarCielo(img) {
  const tex = new THREE.CanvasTexture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 2; tex.anisotropy = 8;
  cieloMat.map = tex; cieloMat.needsUpdate = true;
  const alto = 2 * Math.PI * 1000 / 2 * (img.height / img.width); cielo.scale.y = alto; cielo.userData.alto = alto;
}
// Reduce una imagen por pasos de ½ hasta el tamaño máximo (sin dientes de sierra)
function reducir(img, maxW) {
  let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, src = img;
  while (w / 2 >= maxW) { const c = document.createElement("canvas"); c.width = Math.round(w / 2); c.height = Math.round(h / 2);
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); src = c; w = c.width; h = c.height; }
  if (src === img) { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0); src = c; }
  return src;
}
function cargarImagen(url) { return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; }); }

// Mar nebuloso
const marGeo = new THREE.PlaneGeometry(900, 900, 60, 60); marGeo.rotateX(-Math.PI / 2);
const mar = new THREE.Mesh(marGeo, new THREE.MeshStandardMaterial({ color: 0x4f8ea3, transparent: true, opacity: 0.86, flatShading: true, roughness: 0.25, metalness: 0.1 }));
mar.position.y = 0; escena.add(mar);
const marBase = marGeo.attributes.position.array.slice();

// ------------------------------------------------------------ DATOS: facciones y lore
const FACCIONES = {
  cartografos: { nombre: "Cartógrafos del Alba", mejora: "+40 de resistencia máxima", color: "#f2d060", fragmentos: [
    ["Primer pliego", "Dibujamos el mundo antes de que el mundo supiera su forma. Cada línea era una promesa: volver con la luz del alba."],
    ["Carta sin norte", "La brújula dorada no señala el norte. Señala lo que aún no hemos visto. Por eso el mapa nunca termina."],
    ["Pliego rasgado", "Alguien arrancó la última hoja. No fue el viento: la tinta de los santuarios se negó a secarse en ella."],
    ["El Faro", "Cuatro reliquias, cuatro tierras, una sola llama. Quien las lleve al santuario encenderá el Faro del Alba y verá el mundo entero... una vez."]] },
  orden: { nombre: "Orden del Cristal", mejora: "+alcance, +daño y +luz del destello", color: "#7fe0e8", fragmentos: [
    ["Canto del cristal", "El cristal no brilla: recuerda. Cada destello es una voz que tardó mil años en llegar hasta ti."],
    ["Regla de la Orden", "Nadie posee la luz. Se la custodia, se la presta y se la devuelve a la piedra cuando el viajero se marcha."],
    ["Los Guardianes", "Los centinelas no nos protegían a nosotros. Protegían a la reliquia de nosotros mismos."],
    ["El Silencio", "Cuando el último monje apagó su cristal, las islas se elevaron. Dicen que aún cantan, muy arriba, a quien sabe escuchar."]] },
  hijos: { nombre: "Hijos del Pantano", mejora: "+40 de vida máxima", color: "#9ad07a", fragmentos: [
    ["Raíz y agua", "El pantano no es un lugar, es un cuerpo que respira. Caminamos despacio para no despertarlo."],
    ["Luz de fatuo", "Los fatuos son los nuestros que no encontraron la orilla. No los odies: guíalos con luz."],
    ["La marea que sube", "Antes de la bruma hubo un mar claro. Lo cubrimos de musgo y de silencio, y nadie recuerda ya el camino de vuelta."],
    ["Promesa", "Si un extraño llega con las cuatro reliquias, abrid el agua. No será la última visita del mundo: será la primera del nuevo."]] },
};
const RECETAS = [
  { id: "cantimplora", nombre: "Cantimplora mayor", desc: "+2 cargas", coste: { fibra: 3, madera: 2 }, equipo: "cantimplora" },
  { id: "botas", nombre: "Botas de viajero", desc: "+20 % de velocidad", coste: { fibra: 4, madera: 2 }, equipo: "botas" },
  { id: "gema", nombre: "Gema de luz mejorada", desc: "más alcance, más daño y más luz", coste: { cristal: 3, esencia: 2, piedra: 2 }, equipo: "gema" },
  { id: "tonico", nombre: "Tónico", desc: "cura 50 de vida", coste: { fibra: 2, esencia: 1 }, consumible: true },
];

// ------------------------------------------------------------ ESTADO
const mundo = new Mundo(escena);
const ambiente = crearAmbiente(escena);
// Tiempo del mundo (v2): `fase` cuenta estaciones transcurridas; cada año tiene una estación verde y una fría
let fase = 0, tinteFrio = 0, hojasT = 0;
const anoActual = () => Math.floor(fase / 2) + 1, esFria = () => Math.floor(fase) % 2 === 1, nombreEstacion = () => esFria() ? "estación fría" : "estación verde";
const duracionEstacion = () => Math.max(1, window.opcionesJuego?.estacion ?? 8) * 60;
let estado = "carga", ventana = null, tJuego = 0, horaDia = 0.3; // 0..1 (0.25 amanecer, 0.5 mediodía, 0.75 atardecer)
const CICLO = 480;
let J; // jugador
function nuevoJugador() {
  return {
    hitos: {}, etapas: {},
    pos: new THREE.Vector3(0, altura(0, 0), 0), vy: 0, enSuelo: true, rot: 0, vida: 100, vidaMax: 100, res: 100, resMax: 100, nivel: 1, xp: 0,
    inv: { madera: 0, fibra: 0, piedra: 0, cristal: 0, esencia: 0, tonico: 1 }, cant: 3, cantMax: 3,
    equipo: { botas: false, gema: false, cantimplora: false }, fabricado: new Set(),
    ataqueT: -1, golpeado: false, rodarT: -1, invul: 0, respawn: { x: 2, z: 8 }, destellos: 0,
    biomasVistos: new Set(["bosque"]), lugares: {}, est: {}, reliquias: new Set(), lore: new Set(), mejoras: new Set(), diario: [],
    bajas: 0, pasoT: 0, aguaT: 0, nadoT: 0, victoria: false,
  };
}
const heroe = crearHeroeGLB(); escena.add(heroe);
const H = heroe.userData.heroe;
const sombraBlob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
sombraBlob.rotation.x = -Math.PI / 2; escena.add(sombraBlob);
const gemaObj = crearObjeto("gema-luz"); gemaObj.scale.setScalar(0.75); gemaObj.visible = false; escena.add(gemaObj);

const cam = { yaw: Math.PI, pitch: 0.32, dist: 6.5 };
let enemigos = [], proyectiles = [], botin = [], particulas = [];
const estL = (id) => J.est[id] || (J.est[id] = { guardian: false, vencido: false, recogida: false, leido: false, activo: false, poblado: false, limpio: false });

// ------------------------------------------------------------ BARRAS DE VIDA 3D
function crearBarra(ancho = 1.2) {
  const g = new THREE.Group();
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(ancho + 0.08, 0.2), new THREE.MeshBasicMaterial({ color: 0x0d1b28, depthTest: false }));
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(ancho, 0.12), new THREE.MeshBasicMaterial({ color: 0xe0503a, depthTest: false }));
  fr.position.z = 0.001; fondo.renderOrder = 5; fr.renderOrder = 6; g.add(fondo, fr); g.userData = { fr, ancho }; g.visible = false; return g;
}
function ponerBarra(b, r) { b.userData.fr.scale.x = Math.max(0.001, r); b.userData.fr.position.x = -(1 - r) * b.userData.ancho / 2; }

// ------------------------------------------------------------ ENTRADA (teclado y ratón, mando, táctil)
const teclas = new Set(); let pulsado = new Set();
const raton = { bloq: false, dx: 0, dy: 0, clic: false, arrastre: false, x: 0, y: 0 };
const tactil = { mx: 0, my: 0, camId: null, cx: 0, cy: 0, joyId: null };
const accionTactil = new Set();
// Último control usado: cambia los textos de ayuda («E · Recoger» ↔ «Y · Recoger»)
let ultimoControl = "teclado";
const ET = { inter: ["E", "Y"], saltar: ["Espacio", "A"], destello: ["F", "X"], rodar: ["C", "B"], correr: ["Mayús", "stick a fondo"], cantimplora: ["Q", "LB"], mochila: ["I", "Select"],
  mapa: ["M", "↑"], diario: ["J", "↓"], pausa: ["Esc", "Start"], aceptar: ["Intro", "A"], atras: ["Esc", "B"], mudo: ["N", "R3"], mover: ["WASD", "Stick izq."] };
const K = (a) => ET[a][ultimoControl === "mando" ? 1 : 0];
function usarControl(c) { if (c !== ultimoControl) { ultimoControl = c; if (J) { pintarBarraRapida(); } pintarAyudas(); } }
function pintarAyudas() {
  $("ayudaInv").textContent = `${K("atras")} / ${K("mochila")} para cerrar · ${ultimoControl === "mando" ? "cruceta" : "↑↓"} para elegir · ${K("aceptar")} para fabricar`;
  $("ayudaMapa").textContent = `${K("atras")} o ${K("mapa")} para cerrar`;
  $("ayudaDiario").textContent = `${K("atras")} o ${K("diario")} para cerrar · ${ultimoControl === "mando" ? "cruceta" : "↑↓"} para cambiar de pestaña`;
  $("titulo").querySelector(".pista").textContent = ultimoControl === "mando" ? "Cruceta o stick: elegir · A: aceptar · B: volver" : "Flechas e Intro (o ratón) para elegir · Esc: volver";
}
addEventListener("keydown", (e) => {
  if (["Tab", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  usarControl("teclado");
  if (!teclas.has(e.code)) pulsado.add(e.code); teclas.add(e.code); audio.iniciar();
});
addEventListener("keyup", (e) => teclas.delete(e.code));
addEventListener("blur", () => teclas.clear());
canvas.addEventListener("mousedown", (e) => {
  audio.iniciar(); usarControl("teclado");
  if (e.button === 2) raton.arrastre = true;
  if (estado !== "jugando" || ventana) return;
  if (!raton.bloq && e.button === 0) { canvas.requestPointerLock?.(); }
  if (e.button === 0) raton.clic = true;
});
addEventListener("mouseup", (e) => { if (e.button === 2) raton.arrastre = false; });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("contextmenu", (e) => { if (estado === "jugando" || estado === "pausa") e.preventDefault(); }); // al girar la cámara con el botón derecho y soltarlo sobre el HUD salía el menú del navegador
document.addEventListener("pointerlockchange", () => { raton.bloq = document.pointerLockElement === canvas; });
addEventListener("mousemove", (e) => {
  if (raton.bloq) { raton.dx += e.movementX; raton.dy += e.movementY; }
  else if (raton.arrastre) { raton.dx += e.clientX - raton.x; raton.dy += e.clientY - raton.y; } // sin captura: arrastrar con el botón derecho
  raton.x = e.clientX; raton.y = e.clientY; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) usarControl("teclado");
});
addEventListener("wheel", (e) => { if (estado === "jugando" && !ventana) cam.dist = Math.min(11, Math.max(3.5, cam.dist + Math.sign(e.deltaY) * 0.6)); });

// Táctil
const esTactil = "ontouchstart" in window || navigator.maxTouchPoints > 0;
if (esTactil) {
  const joy = document.querySelector("#tactil .joy"), mango = joy.querySelector("i");
  joy.addEventListener("touchstart", (e) => { tactil.joyId = e.changedTouches[0].identifier; e.preventDefault(); audio.iniciar(); }, { passive: false });
  addEventListener("touchmove", (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === tactil.joyId) { const r = joy.getBoundingClientRect(); let x = (t.clientX - r.left - 70) / 55, y = (t.clientY - r.top - 70) / 55; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
        tactil.mx = x; tactil.my = y; mango.style.transform = `translate(${x * 45}px,${y * 45}px)`; }
      if (t.identifier === tactil.camId) { raton.dx += (t.clientX - tactil.cx) * 2; raton.dy += (t.clientY - tactil.cy) * 2; tactil.cx = t.clientX; tactil.cy = t.clientY; }
    }
  }, { passive: false });
  addEventListener("touchend", (e) => { for (const t of e.changedTouches) { if (t.identifier === tactil.joyId) { tactil.joyId = null; tactil.mx = tactil.my = 0; mango.style.transform = ""; } if (t.identifier === tactil.camId) tactil.camId = null; } });
  canvas.addEventListener("touchstart", (e) => { const t = e.changedTouches[0]; if (t.clientX > innerWidth * 0.35) { tactil.camId = t.identifier; tactil.cx = t.clientX; tactil.cy = t.clientY; } audio.iniciar(); }, { passive: true });
  document.querySelectorAll("#tactil [data-t]").forEach(b => b.addEventListener("touchstart", (e) => { e.preventDefault(); e.stopPropagation(); accionTactil.add(b.dataset.t); audio.iniciar(); }, { passive: false }));
}

// Mando (Gamepad API, disposición estándar). Zona muerta 0,2.
const ZONA = 0.2;
let mandoPrev = [], padConectado = false, stickNav = 0, stickT = 0;
function toast(t) { const e = $("toast"); e.textContent = t; e.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => e.style.opacity = 0, 2600); }
function mandoDetectado(p) {
  if (padConectado) return; padConectado = true; $("iconoMando").classList.remove("oculto"); toast("Mando conectado"); usarControl("mando");
}
addEventListener("gamepadconnected", (e) => mandoDetectado(e.gamepad));
addEventListener("gamepaddisconnected", () => { const p = navegadorMando(); if (!p) { padConectado = false; $("iconoMando").classList.add("oculto"); toast("Mando desconectado"); usarControl("teclado"); } });
function navegadorMando() { const pads = navigator.getGamepads ? navigator.getGamepads() : []; return [...pads].find(p => p && p.connected !== false); }
function leerMando(dt) {
  const p = navegadorMando();
  const r = { mx: 0, my: 0, cx: 0, cy: 0, zoom: 0, b: [], nuevo: [], nav: 0 };
  if (!p) return r;
  mandoDetectado(p);
  const z = (v) => { v = v || 0; if (Math.abs(v) < ZONA) return 0; return Math.sign(v) * (Math.abs(v) - ZONA) / (1 - ZONA); };
  r.mx = z(p.axes[0]); r.my = z(p.axes[1]); r.cx = z(p.axes[2]); r.cy = z(p.axes[3]);
  r.b = p.buttons.map(b => !!(b.pressed || b.value > 0.6)); r.nuevo = r.b.map((v, i) => v && !mandoPrev[i]); mandoPrev = r.b;
  r.zoom = (r.b[7] ? 1 : 0) - (r.b[5] ? 1 : 0); // RT aleja, RB acerca
  if (r.nuevo.some(Boolean) || Math.hypot(r.mx, r.my) > 0.3 || Math.hypot(r.cx, r.cy) > 0.3) { usarControl("mando"); audio.iniciar(); }
  // Navegación de menús: cruceta, o stick izquierdo con repetición
  if (r.nuevo[12] || r.nuevo[14]) r.nav = -1; else if (r.nuevo[13] || r.nuevo[15]) r.nav = 1;
  const ds = (p.axes[1] || 0) < -0.6 || (p.axes[0] || 0) < -0.6 ? -1 : (p.axes[1] || 0) > 0.6 || (p.axes[0] || 0) > 0.6 ? 1 : 0;
  stickT -= dt; if (ds !== stickNav) { stickNav = ds; stickT = 0.35; if (ds) r.nav = ds; } else if (ds && stickT < 0) { stickT = 0.18; r.nav = ds; }
  return r;
}
function vibrar() {
  const p = navegadorMando(); const a = p && p.vibrationActuator; if (!a || !a.playEffect) return;
  try { a.playEffect("dual-rumble", { duration: 180, strongMagnitude: 0.7, weakMagnitude: 0.4 }); } catch (e) {}
}

// Navegación de menús con teclado/mando: foco entre botones visibles
function capaActiva() {
  for (const id of ["pControles", "pCreditos", "pFin", "pPausa"]) if (!$(id).classList.contains("oculto")) return $(id);
  if (ventana) return $(ventana);
  if (estado === "titulo") return $("titulo");
  return null;
}
function botonesVisibles() { const c = capaActiva(); return c ? [...c.querySelectorAll("button.btn:not(:disabled)")].filter(b => b.offsetParent !== null) : []; }
function indiceFoco() { return botonesVisibles().findIndex(b => b.classList.contains("foco")); }
function enfocar(i) {
  const bs = botonesVisibles(); document.querySelectorAll("button.foco").forEach(b => b.classList.remove("foco"));
  if (!bs.length) return; i = Math.max(0, Math.min(bs.length - 1, i)); bs[i].classList.add("foco"); bs[i].scrollIntoView({ block: "nearest" });
}
const memoriaFoco = {}; // último botón con foco de cada capa (al volver de «Controles» se recupera)
function mantenerFoco() {
  const bs = botonesVisibles(), capa = capaActiva();
  if (!bs.length) { if (document.querySelector("button.foco")) document.querySelectorAll("button.foco").forEach(b => b.classList.remove("foco")); return; }
  document.querySelectorAll("button.foco").forEach(b => { if (!bs.includes(b)) b.classList.remove("foco"); });
  if (!bs.some(b => b.classList.contains("foco"))) enfocar(Math.min(memoriaFoco[capa.id] || 0, bs.length - 1));
  memoriaFoco[capa.id] = bs.findIndex(b => b.classList.contains("foco"));
}
function navegarMenu(dir) { const bs = botonesVisibles(); if (!bs.length) return; const i = indiceFoco(); enfocar((i < 0 ? 0 : i + dir + bs.length) % bs.length); audio.menu(); }
function aceptarMenu() { const bs = botonesVisibles(), i = indiceFoco(); if (i >= 0) bs[i].click(); }

// ------------------------------------------------------------ UI
function mostrar(id, si = true) { $(id).classList.toggle("oculto", !si); }
function chat(quien, texto) {
  const d = document.createElement("div"); d.innerHTML = (quien ? `<span class="quien">[${quien}]</span> ` : "") + texto;
  $("chat").appendChild(d); while ($("chat").children.length > 5) $("chat").firstChild.remove();
  setTimeout(() => d.remove(), 12000);
}
let avisoT = 0;
function aviso(t, s = "", dur = 3.5, icono = "") { const a = $("aviso"); a.querySelector("h2").textContent = t; if (icono) a.querySelector("h2").insertAdjacentHTML("beforeend", " " + icono); a.querySelector("p").textContent = s; a.style.opacity = 1; avisoT = dur; }
function anotar(t) { J.diario.push({ t, dia: Math.floor(tJuego / CICLO) + 1 }); }
function flotante(pos, txt, color = "#fff1d0", grande = 0) {
  const d = document.createElement("div"); d.className = "flota"; d.textContent = txt; d.style.color = color; if (grande) { d.style.fontSize = grande + "px"; d.style.fontWeight = "800"; } $("textosFlotantes").appendChild(d);
  particulas.push({ div: d, pos: pos.clone(), vida: 1.1 });
}
function pintarBarraRapida() {
  const br = $("barraRapida"); br.innerHTML = "";
  [[K("cantimplora"), "cantimplora", `${J.cant}`], [K("mapa"), "mapa", ""], [K("diario"), "diario", ""], ["", "brujula", ""], [K("mochila"), "gema", ""]].forEach(([k, t, n]) => {
    const r = document.createElement("div"); r.className = "ranura"; const c = document.createElement("canvas"); icono(c, t, 44); r.appendChild(c);
    r.insertAdjacentHTML("beforeend", `<b>${k}</b><em>${n}</em>`); br.appendChild(r);
  });
}
const xpNecesaria = () => 40 + J.nivel * 40;
const vidaMaxCalc = () => 100 + (J.nivel - 1) * 15 + (J.mejoras.has("hijos") ? 40 : 0);
const resMaxCalc = () => 100 + (J.mejoras.has("cartografos") ? 40 : 0);
const alcanceDestello = () => 4.2 + (J.equipo.gema ? 1.4 : 0) + (J.mejoras.has("orden") ? 1 : 0);
const danoDestello = () => 12 + J.nivel * 3 + (J.equipo.gema ? 7 : 0) + (J.mejoras.has("orden") ? 5 : 0);
const potenciaLuz = () => 1 + (J.equipo.gema ? 0.7 : 0) + (J.mejoras.has("orden") ? 0.5 : 0);
const esNoche = () => horaDia < 0.22 || horaDia > 0.8;
function actualizarHUD() {
  J.vidaMax = vidaMaxCalc(); J.resMax = resMaxCalc(); J.cantMax = 3 + (J.equipo.cantimplora ? 2 : 0);
  $("bVida").querySelector("i").style.width = (J.vida / J.vidaMax * 100) + "%"; $("bVida").querySelector("span").textContent = `${Math.ceil(J.vida)} / ${J.vidaMax}`;
  $("bRes").querySelector("i").style.width = (J.res / J.resMax * 100) + "%"; $("bRes").querySelector("span").textContent = `Resistencia ${Math.ceil(J.res)}`;
  $("bXp").querySelector("i").style.width = (J.xp / xpNecesaria() * 100) + "%";
  $("nivel").textContent = `Nivel ${J.nivel} · Explorador`;
  const est = []; const b = bioma(J.pos.x, J.pos.z);
  if (b === "desierto" && !esNoche()) est.push("☀ Calor");
  if (clima.tipo) est.push({ lluvia: "☂ Lluvia", nevada: "❄ Nevada", calima: "≋ Calima" }[clima.tipo]);
  if (esNoche()) est.push("☾ Noche"); if (cuevaK > 0.5) est.push("◖ Cueva");
  if (J.equipo.botas) est.push("» Botas"); if (J.equipo.gema) est.push("✧ Gema mejorada");
  for (const f of J.mejoras) est.push("★ " + FACCIONES[f].nombre.split(" ")[0]);
  if (padConectado) est.push("🎮 Mando");
  $("estados").innerHTML = est.map(e => `<span class="estado">${e}</span>`).join("");
  $("region").textContent = BIOMAS[b].nombre;
  const rel = ["bosque", "desierto", "pantano", "mar"].map(x => J.reliquias.has(x) ? "◆" : "◇").join("");
  $("infoHud").innerHTML = `<span id="estacionHud" data-estacion="${esFria() ? "fria" : "verde"}">${iconoEstacion()} Año ${anoActual()} · ${nombreEstacion()}</span><br>Reliquias ${rel} (${J.reliquias.size}/4)<br>Lugares: ${Object.keys(J.lugares).length} · Mapa: ${mundo.porcentaje()} %`;
  const ems = $("barraRapida").querySelectorAll("em"); if (ems[0]) ems[0].textContent = J.cant;
}

// Brújula dorada del HUD
const brujulaC = $("brujulaHud"); brujulaC.width = 420 * DPR; brujulaC.height = 52 * DPR; brujulaC.style.width = "420px"; brujulaC.style.height = "52px";
function objetivoBrujula() {
  let mejor = null;
  for (const L of lugaresCerca(J.pos.x, J.pos.z, 4)) { if (J.lugares[L.id]) continue; const d = Math.hypot(L.x - J.pos.x, L.z - J.pos.z); if (!mejor || d < mejor.d) mejor = { x: L.x, z: L.z, id: L.id, d }; }
  return mejor;
}
let objBrujula = null, brujT = 0, brujPulso = -9;
function pintarBrujula() {
  const c = brujulaC.getContext("2d"); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, 420, 52);
  c.fillStyle = "rgba(13,27,40,.88)"; c.strokeStyle = "#3d8d9b"; c.lineWidth = 3; c.beginPath(); c.roundRect(4, 4, 412, 30, 12); c.fill(); c.stroke();
  const rumbo = -cam.yaw + Math.PI; // ángulo de la cámara (0 = norte, -z)
  const px = (ang) => { let d = ang - rumbo; d = Math.atan2(Math.sin(d), Math.cos(d)); return 210 + d / (Math.PI / 2) * 190; };
  c.font = "bold 13px Trebuchet MS"; c.textAlign = "center"; c.textBaseline = "middle";
  [["N", 0], ["E", Math.PI / 2], ["S", Math.PI], ["O", -Math.PI / 2]].forEach(([t, a]) => { const x = px(a); if (x > 14 && x < 406) { c.fillStyle = t === "N" ? "#f07a5a" : "#e9cd9b"; c.fillText(t, x, 19); } });
  for (let i = 0; i < 16; i++) { const x = px(i / 16 * Math.PI * 2); if (x > 14 && x < 406 && i % 4) { c.fillStyle = "rgba(233,205,155,.45)"; c.fillRect(x - 1, 14, 2, 10); } }
  if (objBrujula) {
    const a = Math.atan2(objBrujula.x - J.pos.x, -(objBrujula.z - J.pos.z)); let x = px(a); x = Math.max(16, Math.min(404, x));
    const k = Math.max(0, 1 - (tJuego - brujPulso) * 3); // latido: se apaga en ~0,33 s
    c.shadowColor = "#f2d060"; c.shadowBlur = 6 + k * 18; c.fillStyle = k > 0.3 ? "#fff0a8" : "#f2d060";
    const s = 1 + k * 0.35;
    c.beginPath(); c.moveTo(x, 19 - 10 * s); c.lineTo(x + 7 * s, 19); c.lineTo(x, 19 + 10 * s); c.lineTo(x - 7 * s, 19); c.closePath(); c.fill(); c.shadowBlur = 0;
    c.strokeStyle = "#1b2135"; c.lineWidth = 2; c.stroke();
  }
  c.fillStyle = "#e9cd9b"; c.fillRect(209, 4, 2, 6);
}

// Minimapa
const mini = $("minimapa"); const MINI = 170; mini.width = mini.height = MINI * DPR; mini.style.width = mini.style.height = MINI + "px";
const miniFondo = document.createElement("canvas"); miniFondo.width = miniFondo.height = 64; let miniT = 0, miniCentro = { x: 0, z: 0 };
const ESC_MINI = 2.4; // metros por píxel lógico
function colorTerreno(x, z) {
  const h = altura(x, z), b = bioma(x, z);
  if (h < 0) return h < -4 ? [26, 55, 71] : [61, 141, 155];
  if (b === "pantano") return h < 0.45 ? [61, 141, 155] : [107, 122, 62];
  if (b === "desierto") return [219, 168, 104];
  if (b === "mar") return [191, 172, 141];
  if (h > 22) return [105, 88, 68];
  return [47 - h * 0.5, 90 - h, 60];
}
function rehacerMiniFondo() {
  const x = miniFondo.getContext("2d"), img = x.createImageData(64, 64); miniCentro = { x: J.pos.x, z: J.pos.z };
  const paso = MINI * ESC_MINI / 64;
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const c = colorTerreno(miniCentro.x + (i - 32) * paso, miniCentro.z + (j - 32) * paso), k = (j * 64 + i) * 4;
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
const iconosMapa = {};
function iconoMapa(t) { if (!iconosMapa[t]) { const c = document.createElement("canvas"); icono(c, t, 22); iconosMapa[t] = c; } return iconosMapa[t]; }
function pintarMinimapa() {
  const c = mini.getContext("2d"); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, MINI, MINI);
  c.save(); c.beginPath(); c.arc(MINI / 2, MINI / 2, MINI / 2, 0, Math.PI * 2); c.clip();
  const off = { x: (miniCentro.x - J.pos.x) / ESC_MINI, z: (miniCentro.z - J.pos.z) / ESC_MINI };
  c.imageSmoothingEnabled = true; c.drawImage(miniFondo, off.x, off.z, MINI, MINI);
  const P = (x, z) => [MINI / 2 + (x - J.pos.x) / ESC_MINI, MINI / 2 + (z - J.pos.z) / ESC_MINI];
  for (const e of enemigos) { const [x, y] = P(e.pos.x, e.pos.z); c.fillStyle = e.jefe ? "#c9a8ff" : "#e0503a"; c.beginPath(); c.arc(x, y, e.jefe ? 5 : 3, 0, 7); c.fill(); }
  for (const id in J.lugares) { const L = J.lugares[id]; const [x, y] = P(L.x, L.z); c.drawImage(iconoMapa(L.tipo), x - 8, y - 8, 16, 16); }
  c.restore();
  c.save(); c.translate(MINI / 2, MINI / 2); c.rotate(Math.PI - J.rot); c.fillStyle = "#fff1d0"; c.strokeStyle = "#1b2135"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill(); c.stroke(); c.restore();
  c.fillStyle = "#f07a5a"; c.font = "bold 13px Trebuchet MS"; c.textAlign = "center"; c.fillText("N", MINI / 2, 14);
}

// Mapa grande: niebla sobre lo no pisado
const coloresTrozo = new Map();
function colorTrozo(k) {
  if (!coloresTrozo.has(k)) { const [cx, cz] = k.split(",").map(Number), arr = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) arr.push(colorTerreno(cx * TAM + (i + 0.5) * TAM / 4, cz * TAM + (j + 0.5) * TAM / 4));
    coloresTrozo.set(k, arr); }
  return coloresTrozo.get(k);
}
function pintarMapaGrande() {
  const cv = $("mapaCanvas"), r = cv.getBoundingClientRect(); cv.width = r.width * DPR; cv.height = r.height * DPR;
  const c = cv.getContext("2d"); c.setTransform(DPR, 0, 0, DPR, 0, 0); const W = r.width, H2 = r.height;
  c.fillStyle = "#0d1b28"; c.fillRect(0, 0, W, H2);
  c.strokeStyle = "rgba(127,224,232,.07)"; for (let i = 0; i < W; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 40, H2); c.stroke(); }
  const px = 24; // píxeles por trozo
  const S = (x, z) => [W / 2 + (x - J.pos.x) / TAM * px, H2 / 2 + (z - J.pos.z) / TAM * px];
  for (const k of mundo.descubiertos) {
    const [cx, cz] = k.split(",").map(Number), [x, y] = S(cx * TAM, cz * TAM); if (x < -px || y < -px || x > W || y > H2) continue;
    colorTrozo(k).forEach((col, i) => { c.fillStyle = `rgb(${col})`; c.fillRect(x + (i % 4) * px / 4, y + Math.floor(i / 4) * px / 4, px / 4 + 0.5, px / 4 + 0.5); });
  }
  for (const id in J.hitos) { const [hx, hz, gr] = J.hitos[id], [x, y] = S(hx, hz); if (x < 0 || y < 0 || x > W || y > H2) continue; const e = gr ? 4.5 : 3; c.fillStyle = gr ? "#f2d060" : "#cfe4f0"; c.strokeStyle = "#0d1b28"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y - e); c.lineTo(x + e, y); c.lineTo(x, y + e); c.lineTo(x - e, y); c.closePath(); c.fill(); c.stroke(); }
  for (const id in J.lugares) { const L = J.lugares[id]; const [x, y] = S(L.x, L.z); if (x < 0 || y < 0 || x > W || y > H2) continue;
    c.fillStyle = "rgba(13,27,40,.75)"; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); c.drawImage(iconoMapa(L.tipo), x - 9, y - 9, 18, 18); }
  const [x, y] = S(J.pos.x, J.pos.z); c.save(); c.translate(x, y); c.rotate(Math.PI - J.rot); c.fillStyle = "#f07a5a"; c.strokeStyle = "#1b2135"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
  $("mapaPct").textContent = `Mapa explorado: ${mundo.porcentaje()} %`;
}

function pintarInventario() {
  const prev = indiceFoco();
  const li = $("listaInv"); li.innerHTML = "";
  for (const [k, v] of Object.entries(J.inv)) {
    const d = document.createElement("div"); d.className = "item"; const c = document.createElement("canvas"); icono(c, k, 30); d.appendChild(c);
    d.insertAdjacentHTML("beforeend", `<span class="n">${NOMBRES[k]}</span><span class="c">${v}</span>`); li.appendChild(d);
  }
  const le = $("listaEquipo"); le.innerHTML = "";
  const eq = [["gema", J.equipo.gema ? "Gema de luz mejorada" : "Gema de luz"], ["cantimplora", `Cantimplora ${J.cant}/${J.cantMax}`], ["mapa", "Mapa incompleto"], ["brujula", "Brújula dorada"], ["diario", "Diario del explorador"]];
  if (J.equipo.botas) eq.push(["botas", NOMBRES.botas]);
  for (const x of ["bosque", "desierto", "pantano", "mar"]) if (J.reliquias.has(x)) eq.push(["reliquia", `Reliquia · ${BIOMAS[x].nombre}`]);
  for (const [k, n] of eq) { const d = document.createElement("div"); d.className = "item"; const c = document.createElement("canvas"); icono(c, k, 36); d.appendChild(c); d.insertAdjacentHTML("beforeend", `<span class="n">${n}</span>`); le.appendChild(d); }
  const lr = $("listaRecetas"); lr.innerHTML = "";
  for (const r of RECETAS) {
    const hecha = !r.consumible && J.fabricado.has(r.id);
    const puede = !hecha && Object.entries(r.coste).every(([k, v]) => J.inv[k] >= v);
    const d = document.createElement("div"); d.className = "receta" + (hecha ? " hecha" : "");
    const c = document.createElement("canvas"); icono(c, r.id, 30); d.appendChild(c);
    const coste = Object.entries(r.coste).map(([k, v]) => `${v} ${NOMBRES[k].toLowerCase()} (${J.inv[k]})`).join(", ");
    d.insertAdjacentHTML("beforeend", `<div class="t"><b>${r.nombre}</b> — ${r.desc}<small>${coste}</small></div>`);
    const b = document.createElement("button"); b.className = "btn"; b.textContent = hecha ? "Hecho" : "Fabricar"; b.disabled = !puede;
    b.onclick = () => fabricar(r); d.appendChild(b); lr.appendChild(d);
  }
  const lu = $("listaUsar"); lu.innerHTML = "";
  const bt = document.createElement("button"); bt.className = "btn"; bt.textContent = `Beber tónico (${J.inv.tonico})`; bt.disabled = !(J.inv.tonico > 0 && J.vida < J.vidaMax);
  bt.onclick = () => { J.inv.tonico--; J.vida = Math.min(J.vidaMax, J.vida + 50); audio.recoger(); flotante(J.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), "+50", "#7fe0e8"); pintarInventario(); }; lu.appendChild(bt);
  if (prev >= 0) enfocar(prev);
}
function fabricar(r) {
  for (const [k, v] of Object.entries(r.coste)) J.inv[k] -= v;
  if (r.consumible) J.inv.tonico++;
  else { J.fabricado.add(r.id); if (r.equipo === "cantimplora") { J.cantMax += 2; J.cant = J.cantMax; } else J.equipo[r.equipo] = true; anotar(`Fabriqué: ${r.nombre}.`); }
  audio.fabricar(); chat(null, `Has fabricado <b>${r.nombre}</b>.`); pintarInventario();
}
let diarioTab = "lugares";
function pintarDiario() {
  $("tabLugares").classList.toggle("activa", diarioTab === "lugares"); $("tabFacciones").classList.toggle("activa", diarioTab === "facciones");
  const el = $("diarioTexto");
  if (diarioTab === "lugares") {
    const ls = Object.values(J.lugares);
    el.innerHTML = `<p><b>Nivel ${J.nivel}</b> · Criaturas vencidas: ${J.bajas} · Lugares: ${ls.length} · Reliquias: ${J.reliquias.size}/4 · Mapa: ${mundo.porcentaje()} %</p>
    <h3>Lugares descubiertos</h3><ul>${ls.length ? ls.map(L => `<li><b>${L.nombre}</b> — ${NOMBRES[L.tipo]} · ${BIOMAS[L.bioma].nombre}</li>`).join("") : "<li>Ninguno todavía. Sigue la brújula dorada.</li>"}</ul>
    <h3>Anotaciones</h3><ul>${J.diario.slice(-12).reverse().map(e => `<li>Día ${e.dia}: ${e.t}</li>`).join("")}</ul>`;
  } else {
    el.innerHTML = Object.entries(FACCIONES).map(([id, f]) => {
      const n = f.fragmentos.filter((_, i) => J.lore.has(id + ":" + i)).length;
      return `<div class="fac"><h3>${f.nombre} · ${n}/4 ${J.mejoras.has(id) ? "· ★ mejora: " + f.mejora : ""}</h3>` + f.fragmentos.map(([t, x], i) => J.lore.has(id + ":" + i)
        ? `<div class="lore"><b>${t}.</b> ${x}</div>` : `<div class="lore vacio">Fragmento por descubrir…</div>`).join("") + `</div>`;
    }).join("") + `<div class="ayuda">Completa los cuatro fragmentos de una facción para obtener su mejora permanente.</div>`;
  }
}
$("tabLugares").onclick = () => { diarioTab = "lugares"; pintarDiario(); };
$("tabFacciones").onclick = () => { diarioTab = "facciones"; pintarDiario(); };
function abrirVentana(id) {
  memoriaFoco[id] = 0;
  if (ventana === id) { cerrarVentana(); return; }
  cerrarVentana(); ventana = id; mostrar(id); document.exitPointerLock?.(); audio.menu(); document.querySelectorAll("button.foco").forEach(b => b.classList.remove("foco"));
  if (id === "inventario") pintarInventario(); if (id === "mapaGrande") pintarMapaGrande(); if (id === "diario") pintarDiario(); pintarAyudas();
}
function cerrarVentana() { if (ventana) mostrar(ventana, false); ventana = null; document.querySelectorAll("button.foco").forEach(b => b.classList.remove("foco")); }
$("bCerrarInv").onclick = $("bCerrarMapa").onclick = $("bCerrarDiario").onclick = () => cerrarVentana();

// ------------------------------------------------------------ FLUJO DE PANTALLAS
$("bJugar").onclick = () => empezar();
$("bControles").onclick = () => mostrar("pControles");
$("bCreditos").onclick = () => mostrar("pCreditos");
document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => { mostrar("pControles", false); mostrar("pCreditos", false); });
$("bSeguir").onclick = () => pausar(false);
$("bPControles").onclick = () => mostrar("pControles");
$("bSalir").onclick = () => { pausar(false); irTitulo(); };
$("bMudoP").onclick = () => alternarMudo();
$("btnMudo").onclick = () => alternarMudo();
function alternarMudo() { audio.iniciar(); const m = audio.alternarMudo(); $("btnMudo").textContent = m ? "🔇" : "🔊"; $("bMudoP").textContent = m ? "Activar sonido" : "Silencio"; }

function irTitulo() {
  memoriaFoco.titulo = 0;
  estado = "titulo"; mostrar("titulo"); mostrar("hud", false); mostrar("tactil", false); mostrar("pFin", false); cerrarVentana();
  document.exitPointerLock?.();
}
function pausar(si) {
  if (si && estado === "jugando") { memoriaFoco.pPausa = 0; estado = "pausa"; mostrar("pPausa"); document.exitPointerLock?.(); }
  else if (!si && estado === "pausa") { estado = "jugando"; mostrar("pPausa", false); mostrar("pControles", false); }
}
// Pausa sin menú (la usa la tecla T, js/pedir.js) y guardado de la partida para recargar sin perderla
function congelar(si) { if (si && estado === "jugando") estado = "pausa"; else if (!si && estado === "pausa" && $("pPausa").classList.contains("oculto")) estado = "jugando"; }
function guardarPartida() {
  const j = {}; for (const [k, v] of Object.entries(J)) j[k] = v instanceof Set ? { __set: [...v] } : v && v.isVector3 ? { __v: v.toArray() } : v;
  return { v: 2, fase, J: j, hora: horaDia, t: tJuego, cam: { ...cam }, descubiertos: [...mundo.descubiertos], recogidos: [...mundo.recogidos] };
}
function cargarPartida(o) {
  for (const [k, v] of Object.entries(o.J)) J[k] = v && v.__set ? new Set(v.__set) : v && v.__v ? new THREE.Vector3().fromArray(v.__v) : v;
  // los guardianes y enemigos no se guardan: los lugares sin terminar vuelven a poblarse
  for (const e of Object.values(J.est)) { if (!e.vencido) e.guardian = false; e.poblado = false; }
  J.ataqueT = -1; J.rodarT = -1; J.golpeado = false; J.invul = 1; J.vy = 0; J.enSuelo = true;
  horaDia = o.hora; tJuego = o.t; Object.assign(cam, o.cam);
  J.hitos = J.hitos || {}; J.etapas = J.etapas || {};
  if (o.v === 2) { fase = o.fase || 0; for (const k of o.descubiertos) mundo.descubiertos.add(k); for (const k of o.recogidos) mundo.recogidos.add(k); }
  else { // partida de la v1: el mundo es otro. Se conservan nivel, inventario, reliquias y lore; lugares y mapa empiezan de nuevo
    fase = 0; J.lugares = {}; J.est = {}; J.pos.set(2, 0, 8); J.respawn = { x: 2, z: 8 };
    chat(null, "El mundo ha cambiado desde tu última visita: el mapa empieza de nuevo, pero conservas lo que llevabas.");
  }
  aplicarEstacion(true);
  teletransportar(J.pos.x, J.pos.z); pintarBarraRapida(); actualizarHUD();
}
function limpiarEntidades() {
  for (const e of enemigos) escena.remove(e.obj, e.barra); enemigos = [];
  for (const p of proyectiles) escena.remove(p.obj); proyectiles = [];
  for (const b of botin) escena.remove(b.obj); botin = [];
  for (const c of chispas) escena.remove(c.m); chispas.length = 0;
}
function empezar() {
  audio.iniciar(); limpiarEntidades();
  H.reiniciar(); J = nuevoJugador(); J.pos.set(2, altura(2, 8), 8); J.respawn = { x: 2, z: 8 }; J.rot = Math.PI; cam.yaw = 0; tJuego = 0; horaDia = 0.3; fase = 0; aplicarEstacion(true);
  mundo.limpiar(); coloresTrozo.clear();
  while (mundo.actualizar(J.pos.x, J.pos.z)) {}
  mostrar("titulo", false); mostrar("hud"); if (esTactil) mostrar("tactil"); estado = "jugando";
  pintarBarraRapida(); rehacerMiniFondo(); $("chat").innerHTML = "";
  anotar("Llegué a los Bosques Bioluminiscentes con un mapa en blanco y una brújula dorada que late.");
  aviso("Mundo Infinito II", "Sigue la brújula dorada: algo espera ser descubierto");
  setTimeout(() => { if (estado === "jugando") chat(null, `Mueve la cámara con el ratón o el stick derecho · <b>${K("inter")}</b> interactuar · <b>${K("destello")}</b> destello`); }, 5000);
}
function finPartida(victoria) {
  estado = "fin"; document.exitPointerLock?.(); cerrarVentana(); mostrar("pFin"); memoriaFoco.pFin = 0;
  $("finTitulo").textContent = victoria ? "¡El Faro del Alba se enciende!" : "Has caído";
  const lore = J.lore.size;
  $("finTexto").innerHTML = victoria
    ? `Las cuatro reliquias arden a la vez y una columna de luz sube hasta las islas del cielo.<br>Lugares descubiertos: <b>${Object.keys(J.lugares).length}</b> · Reliquias: <b>${J.reliquias.size}/4</b> · Fragmentos de lore: <b>${lore}/12</b> · Mapa explorado: <b>${mundo.porcentaje()} %</b><br>El mundo no termina aquí: aún queda mucho por descubrir.`
    : `El mundo es enorme y silencioso. Despertarás en el último santuario, pero perderás parte de los recursos que llevabas. Las reliquias y el lore se quedan contigo.`;
  const fb = $("finBotones"); fb.innerHTML = "";
  const b1 = document.createElement("button"); b1.className = "btn"; b1.textContent = victoria ? "Seguir explorando" : "Reaparecer";
  b1.onclick = () => { mostrar("pFin", false); estado = "jugando"; H.reiniciar(); if (!victoria) reaparecer(); };
  const b2 = document.createElement("button"); b2.className = "btn"; b2.textContent = "Volver al título"; b2.onclick = () => irTitulo();
  fb.append(b1, b2);
  if (victoria) audio.descubrir(); else audio.dano();
  H.disparar(victoria ? "victoria" : "muerte");
}
function reaparecer() {
  for (const k of ["madera", "fibra", "piedra", "cristal", "esencia", "tonico"]) J.inv[k] = Math.floor(J.inv[k] * 0.7);
  J.vida = J.vidaMax; J.res = J.resMax; J.cant = J.cantMax; J.pos.set(J.respawn.x, altura(J.respawn.x, J.respawn.z), J.respawn.z); J.vy = 0; J.invul = 1.5;
  for (const e of enemigos) { if (e.jefe && e.lugarId) estL(e.lugarId).guardian = false; if (e.lugarId) estL(e.lugarId).poblado = false; escena.remove(e.obj, e.barra); } enemigos = [];
  $("jefeBarra").classList.add("oculto");
  while (mundo.actualizar(J.pos.x, J.pos.z)) {} rehacerMiniFondo();
  anotar("Desperté en un santuario, magullado pero con ganas de seguir.");
}

// ------------------------------------------------------------ JUEGO
function ganarXp(n) {
  J.xp += n;
  while (J.xp >= xpNecesaria()) { J.xp -= xpNecesaria(); J.nivel++; J.vidaMax = vidaMaxCalc(); J.vida = J.vidaMax;
    audio.nivel(); aviso(`¡Nivel ${J.nivel}!`, "Más vida y más fuerza"); anotar(`Alcancé el nivel ${J.nivel}.`); }
}
function herirJugador(n, desde) {
  if (J.invul > 0 || estado !== "jugando") return;
  n = Math.round(n); J.vida -= n; J.invul = 0.5; audio.dano(); H.disparar("dano"); vibrar();
  flotante(J.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), "-" + n, "#ff7a5a", 26);
  $("sangre").style.boxShadow = "inset 0 0 140px rgba(192,56,42,.6)"; setTimeout(() => $("sangre").style.boxShadow = "", 250);
  if (desde) { const d = J.pos.clone().sub(desde).setY(0).normalize(); J.pos.addScaledVector(d, 0.6); }
  if (J.vida <= 0) { J.vida = 0; finPartida(false); }
}

// Icono de la estación (v3): copo en la fría, hoja en la verde
function iconoEstacion(t = 15) {
  return esFria()
    ? `<svg class="icoEst" width="${t}" height="${t}" viewBox="-12 -12 24 24" style="vertical-align:-0.15em"><g stroke="#dff2ff" stroke-width="2" stroke-linecap="round" fill="none">${[0, 60, 120].map(a => `<g transform="rotate(${a})"><path d="M0-10V10M-3-7 0-4 3-7M-3 7 0 4 3 7"/></g>`).join("")}</g></svg>`
    : `<svg class="icoEst" width="${t}" height="${t}" viewBox="-12 -12 24 24" style="vertical-align:-0.15em"><path d="M-8 8C-9-4 0-10 9-9 10 0 4 9-8 8Z" fill="#8fd46a" stroke="#1b2135" stroke-width="1.5"/><path d="M-8 8 5-5" stroke="#1b2135" stroke-width="1.5" fill="none"/></svg>`;
}
// Clima por estación (v3): lluvia a ratos en la estación verde, nevadas en la fría en zonas altas y calima en el desierto de día
const clima = { tipo: null, t: 0, espera: 45 + Math.random() * 40, forzado: false }; let fClima = 0;
function actualizarClima(dt, b) {
  if (clima.forzado) return;
  if (clima.tipo) { clima.t -= dt; const noToca = (clima.tipo === "calima") !== (b === "desierto") || (clima.tipo === "nevada" && !esFria()) || (clima.tipo === "lluvia" && esFria()); if (clima.t <= 0 || noToca) { clima.tipo = null; clima.espera = 70 + Math.random() * 110; } return; }
  clima.espera -= dt; if (clima.espera > 0) return;
  if (b === "desierto") { if (!esNoche()) { clima.tipo = "calima"; clima.t = 60 + Math.random() * 60; } else clima.espera = 30; }
  else if (esFria()) { if (J.pos.y > 11) { clima.tipo = "nevada"; clima.t = 55 + Math.random() * 50; chat(null, "Empieza a nevar."); } else clima.espera = 25; }
  else if (b !== "mar") { clima.tipo = "lluvia"; clima.t = 45 + Math.random() * 45; chat(null, "Empieza a llover."); } else clima.espera = 40;
}
// Estaciones y paso de los años (v2)
function aplicarEstacion(directo = false) {
  const cambio = mundo.ponerTiempo(anoActual(), esFria());
  if (directo) { tinteFrio = esFria() ? 1 : 0; tintarFollaje(tinteFrio); hojasT = 0; }
  return cambio;
}
function avanzarTiempo(dt) {
  const antes = Math.floor(fase); fase += dt / duracionEstacion();
  if (Math.floor(fase) !== antes) cambioDeEstacion();
  const obj = esFria() ? 1 : 0; if (tinteFrio !== obj) { tinteFrio += Math.sign(obj - tinteFrio) * Math.min(Math.abs(obj - tinteFrio), dt / 25); tintarFollaje(tinteFrio); }
  if (hojasT > 0) hojasT -= dt;
}
function cambioDeEstacion() {
  aplicarEstacion();
  if (esFria()) { hojasT = 90; aviso(`Año ${anoActual()} · estación fría`, "Caen las hojas y la nieve baja en las cumbres", 4, iconoEstacion(34)); clima.tipo = null; clima.espera = 12 + Math.random() * 30; anotar(`Año ${anoActual()}, estación fría: caen las hojas.`); }
  else { aviso(`Año ${anoActual()} · estación verde`, "La vegetación avanza junto al agua", 4, iconoEstacion(34)); clima.tipo = null; clima.espera = 20 + Math.random() * 40; cronica(); }
  audio.descubrir();
}
// Crónica: al empezar cada año anota qué ha cambiado junto al agua de los lugares que conoces
function cronica() {
  let n = 0; const ano = anoActual();
  for (const L of Object.values(J.lugares)) {
    let C = null; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const c = charcaDe(Math.floor(L.x / 120) + a, Math.floor(L.z / 120) + b); if (c && (!C || Math.hypot(c.x - L.x, c.z - L.z) < Math.hypot(C.x - L.x, C.z - L.z))) C = c; }
    if (!C) continue; const e = etapa(C.x + C.R + 8, C.z, ano), antes = J.etapas[L.id]; J.etapas[L.id] = e;
    if (antes !== undefined && e > antes && n < 3) { n++; anotar(`Año ${ano}, estación verde: la charca cercana a ${L.nombre} ya tiene ${ETAPAS[e]}.`); }
  }
  if (!n) anotar(`Año ${ano}, estación verde: el mundo ha envejecido un año.`);
}
function descubrirHito(Hh) {
  if (J.hitos[Hh.id]) return; J.hitos[Hh.id] = [Math.round(Hh.x), Math.round(Hh.z), Hh.grande ? 1 : 0];
  ganarXp(8); aviso("Hito descubierto", Hh.nombre, 2.6);
  if (Hh.grande) { audio.abrir(); anotar(`Encontré un hito: ${Hh.nombre.toLowerCase()} (${BIOMAS[Hh.bioma].nombre}).`); } else audio.brujula();
}

// Lugares: descubrir, lore, mejoras
function descubrirLugar(L) {
  if (J.lugares[L.id]) return;
  J.lugares[L.id] = { id: L.id, tipo: L.tipo, bioma: L.bioma, nombre: L.nombre, x: L.x, z: L.z };
  { let C = null; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const c = charcaDe(Math.floor(L.x / 120) + a, Math.floor(L.z / 120) + b); if (c && (!C || Math.hypot(c.x - L.x, c.z - L.z) < Math.hypot(C.x - L.x, C.z - L.z))) C = c; } if (C) J.etapas[L.id] = etapa(C.x + C.R + 8, C.z, anoActual()); }
  ganarXp(30); audio.descubrir(); aviso("Lugar descubierto", L.nombre); anotar(`Descubrí: ${L.nombre} (${BIOMAS[L.bioma].nombre}).`);
}
function darLore(faccion, preferido) {
  const f = FACCIONES[faccion];
  for (let k = 0; k < 4; k++) {
    const i = (preferido + k) % 4, id = faccion + ":" + i;
    if (J.lore.has(id)) continue;
    J.lore.add(id); const [t, x] = f.fragmentos[i];
    aviso(`${f.nombre}: «${t}»`, x, 8); anotar(`Fragmento de lore de ${f.nombre}: «${t}».`);
    if (f.fragmentos.every((_, j) => J.lore.has(faccion + ":" + j)) && !J.mejoras.has(faccion)) {
      J.mejoras.add(faccion); J.vidaMax = vidaMaxCalc(); J.resMax = resMaxCalc();
      if (faccion === "hijos") J.vida += 40; if (faccion === "cartografos") J.res += 40;
      setTimeout(() => { aviso(`¡${f.nombre} completada!`, `Mejora permanente: ${f.mejora}`, 5); audio.nivel(); }, 600); anotar(`Completé a ${f.nombre}: ${f.mejora}.`);
    }
    return true;
  }
  return false;
}

// Enemigos
function crearEntidadEnemiga(tipo, x, z, nivel, jefeDef) {
  const def = jefeDef || ENEMIGOS[tipo], obj = crearEnemigo(jefeDef ? jefeDef.id : tipo);
  const e = { tipo: jefeDef ? jefeDef.id : tipo, def, obj, pos: new THREE.Vector3(x, altura(x, z), z), casa: new THREE.Vector3(x, 0, z), nivel,
    vidaMax: Math.round(def.vida * (1 + (nivel - 1) * 0.3)), estado: "vagar", t: Math.random() * 10, cd: 1 + Math.random(), carga: -1, rot: Math.random() * 6,
    dest: null, jefe: !!jefeDef, golpeT: 0, alerta: 0 };
  e.vida = e.vidaMax; e.barra = crearBarra(jefeDef ? 2.4 : 1.2); escena.add(obj, e.barra); enemigos.push(e); return e;
}
const tiposDeBioma = (b, noche) => { const l = Object.entries(ENEMIGOS).filter(([, d]) => d.bioma === b && (noche || !d.nocturno)).map(([k]) => k); return l.length ? l : ["acechador"]; };
const nivelEn = (x, z) => 1 + Math.floor(Math.hypot(x, z) / 300) + Math.floor(J.nivel / 4);
let spawnT = 0;
let pacifico = false; // gancho de prueba: false, true (sin enemigos) o "sin-aparecer" (solo los que ponga la prueba)
function generarEnemigos(dt) {
  if (pacifico) return;
  spawnT -= dt; if (spawnT > 0) return; spawnT = 3;
  const sueltos = enemigos.filter(e => !e.jefe && !e.lugarId).length, noche = esNoche();
  if (sueltos >= (noche ? 4 : 2)) return;
  const a = Math.random() * Math.PI * 2, d = 35 + Math.random() * 25, x = J.pos.x + Math.cos(a) * d, z = J.pos.z + Math.sin(a) * d;
  if (Math.hypot(x - J.respawn.x, z - J.respawn.z) < 30) return;
  const h = altura(x, z), b = bioma(x, z); if (h < 0.3 && b !== "pantano") return;
  const cercaLugar = lugaresCerca(x, z, 1).some(L => Math.hypot(L.x - x, L.z - z) < 60);
  let tipos;
  if (noche && !cercaLugar && Math.random() < 0.6) tipos = b === "pantano" ? ["fatuo", "sombra"] : b === "bosque" ? ["fatuo"] : tiposDeBioma(b, true);
  else if (cercaLugar) return; // de día y junto a un lugar solo hay los suyos
  else tipos = b === "pantano" ? [] : tiposDeBioma(b, false);
  if (!tipos.length) return;
  crearEntidadEnemiga(tipos[Math.floor(Math.random() * tipos.length)], x, z, nivelEn(x, z));
}
// Enemigos propios de un lugar (ruinas y cuevas) y guardián de las ruinas
function poblarLugar(lg, est, d) {
  if (pacifico) return;
  if (!est.limpio && !est.poblado && d < 55 && (lg.tipo === "ruina" || lg.tipo === "cueva")) {
    est.poblado = true; est.generados = 0; est.muertos = 0;
    const tipos = tiposDeBioma(lg.bioma, false), n = lg.tipo === "cueva" ? 2 : 1;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 9 + Math.random() * 5, x = lg.x + Math.cos(a) * r, z = lg.z + Math.sin(a) * r;
      if (altura(x, z) < 0.3) continue; const e = crearEntidadEnemiga(tipos[Math.floor(Math.random() * tipos.length)], x, z, nivelEn(x, z)); e.lugarId = lg.id; est.generados++; }
    if (!est.generados) est.limpio = true;
  }
  if (lg.tipo === "ruina" && !est.vencido && !est.guardian && d < 40) {
    est.guardian = true; const def = JEFES[lg.bioma] || JEFES.bosque, a = lg.rot + 1.2;
    const e = crearEntidadEnemiga(def.id, lg.x + Math.cos(a) * 7, lg.z + Math.sin(a) * 7, nivelEn(lg.x, lg.z) + J.reliquias.size, def); e.lugarId = lg.id;
    aviso(def.nombre, "¡El guardián de la ruina despierta!"); audio.impacto();
  }
}
function matarEnemigo(e) {
  escena.remove(e.obj, e.barra); enemigos.splice(enemigos.indexOf(e), 1); J.bajas++;
  ganarXp(Math.round(e.def.xp * (1 + (e.nivel - 1) * 0.25))); audio.impacto();
  const gotas = e.def.gota || ["esencia", "esencia", "cristal"];
  gotas.forEach((g, i) => soltarBotin(g, e.pos.x + Math.cos(i * 2) * 0.8, e.pos.z + Math.sin(i * 2) * 0.8));
  if (e.lugarId) { const est = estL(e.lugarId);
    if (e.jefe) { est.vencido = true; aviso("¡Guardián vencido!", `${K("inter")}: recoge la reliquia del altar`); anotar(`Vencí a ${e.def.nombre}.`); $("jefeBarra").classList.add("oculto");
      for (let i = 0; i < 2; i++) soltarBotin("piedra", e.pos.x + i, e.pos.z - i); }
    else { est.muertos = (est.muertos || 0) + 1; if (est.muertos >= est.generados) { est.limpio = true; est.poblado = false; } } }
}
const COL_BOTIN = { madera: 0x8a5a34, cristal: 0xa8eef2, fibra: 0x6a8a3a, piedra: 0x8a968c, esencia: 0x7fe0e8 };
function soltarBotin(tipo, x, z) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), mat(COL_BOTIN[tipo] || 0xe9cd9b, { emissive: COL_BOTIN[tipo] || 0xe9cd9b, emissiveIntensity: 0.5 }));
  const y = Math.max(altura(x, z), 0.4); m.position.set(x, y + 0.6, z); m.castShadow = true; escena.add(m); botin.push({ obj: m, tipo, base: y + 0.6, t: Math.random() * 6 });
}
function actualizarEnemigos(dt) {
  if (pacifico === true) { if (enemigos.length) limpiarEntidades(); return; } // gancho de prueba: tampoco guardianes ni enemigos de lugares
  let enCombate = false;
  for (const e of [...enemigos]) {
    e.t += dt; e.cd -= dt; e.golpeT -= dt; e.alerta -= dt;
    const objetivo = J.pos; const d = Math.hypot(objetivo.x - e.pos.x, objetivo.z - e.pos.z);
    if (e.jefe && d > 170) { escena.remove(e.obj, e.barra); enemigos.splice(enemigos.indexOf(e), 1); estL(e.lugarId).guardian = false; $("jefeBarra").classList.add("oculto"); continue; } // el guardián se queda dormido si te alejas
    if (!e.jefe && d > 110) { escena.remove(e.obj, e.barra); enemigos.splice(enemigos.indexOf(e), 1); if (e.lugarId) estL(e.lugarId).poblado = false; continue; }
    // Los que acechan esperan quietos hasta que te acercas
    let vision = e.jefe ? 34 : e.def.acecha && e.alerta < 0 ? 7 : 16; let mov = false, anim = "quieto";
    let fijo = null;
    if (e.fase) { // gólem: preparación → golpe → reposo
      e.faseT += dt; anim = "atacar"; enCombate = true; e.alerta = 8;
      if (e.fase === "prep") { const k = Math.min(1, e.faseT / GOLEM.prep); e.obj.userData.faseK = k;
        fijo = k < 0.78 ? k / 0.78 * 1.0 : 1.0 + (k - 0.78) / 0.22 * (GOLEM.clipGolpe - 1.0);   // brazo atrás despacio y, al final, el puño sale disparado
        if (e.faseT >= GOLEM.prep) { e.fase = "golpe"; e.faseT = 0; golpeDeGolem(e); } }
      else if (e.fase === "golpe") { fijo = GOLEM.clipGolpe + e.faseT / GOLEM.golpe * 0.1; if (e.faseT >= GOLEM.golpe) { e.fase = "reposo"; e.faseT = 0; } }
      else { fijo = GOLEM.clipGolpe + 0.1 + Math.min(1, e.faseT / 1.0) * 0.6; if (e.faseT >= GOLEM.reposo) { e.fase = null; e.cd = 0.6; } }
      mareoDeGolem(e);
    } else if (e.carga >= 0) { // preparando ataque
      e.carga -= dt; anim = "atacar";
      if (e.carga < 0) {
        if (e.def.distancia) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(e.jefe ? 0.45 : 0.25), mat(0x7fe0e8, { emissive: 0x3d8d9b, emissiveIntensity: 1.5 }));
          p.position.copy(e.pos).add(new THREE.Vector3(0, e.jefe ? 2.5 : 1.4, 0)); escena.add(p);
          const dir = J.pos.clone().add(new THREE.Vector3(0, 1, 0)).sub(p.position).normalize();
          proyectiles.push({ obj: p, dir, vel: e.jefe ? 13 : 9, vida: 3, dano: e.def.dano * (1 + (e.nivel - 1) * 0.2) }); }
        else if (d < e.def.rango + 0.8) herirJugador(e.def.dano * (1 + (e.nivel - 1) * 0.2), e.pos);
        e.cd = e.jefe ? 1.6 : 1.4 + Math.random() * 0.6;
      }
    } else if (d < vision && estado === "jugando") {
      enCombate = true; e.alerta = 8; e.rot = Math.atan2(J.pos.x - e.pos.x, J.pos.z - e.pos.z);
      if (d > e.def.rango) { mov = true; anim = "mover"; }
      else if (e.cd <= 0) { if (e.jefe && !e.def.distancia) prepararGolem(e); else e.carga = e.jefe ? 0.7 : 0.45; }
      if (e.jefe && e.def.distancia && e.cd <= 0 && d < 10 && d > e.def.rango && Math.random() < 0.01) e.carga = 0.6;
    } else if (!e.def.acecha) { // vagar cerca de casa
      if (!e.dest || Math.hypot(e.dest.x - e.pos.x, e.dest.z - e.pos.z) < 1) e.dest = { x: e.casa.x + (Math.random() - .5) * 16, z: e.casa.z + (Math.random() - .5) * 16 };
      if (Math.sin(e.t * 0.7) > 0) { e.rot = Math.atan2(e.dest.x - e.pos.x, e.dest.z - e.pos.z); mov = true; anim = "mover"; }
    }
    if (mov) {
      const v = e.def.vel * (anim === "mover" && d < vision ? 1 : 0.5) * dt;
      let nx = e.pos.x + Math.sin(e.rot) * v, nz = e.pos.z + Math.cos(e.rot) * v;
      if (!e.def.vuela && altura(nx, nz) < -0.5 && e.tipo !== "cangrejo") { nx = e.pos.x; nz = e.pos.z; e.dest = null; }
      e.pos.x = nx; e.pos.z = nz;
    }
    e.pos.y = Math.max(altura(e.pos.x, e.pos.z), e.tipo === "cangrejo" || e.jefe ? -1.2 : -0.3) + (e.def.vuela ? 1.3 : 0);
    e.obj.position.copy(e.pos); e.obj.rotation.y = e.rot;
    const s = e.golpeT > 0 ? 1 + e.golpeT * 0.6 : 1; e.obj.scale.set(s, 1 / s, s);
    e.obj.userData.fase = e.fase || null; e.obj.userData.anim?.(e.t, anim, fijo);
    if (e.blancoT > 0) { e.blancoT -= dt; parpadeoBlanco(e, e.blancoT > 0); }
    e.barra.visible = e.vida < e.vidaMax && !e.jefe; e.barra.position.copy(e.pos).add(new THREE.Vector3(0, e.jefe ? 5.5 : 2.4, 0)); e.barra.quaternion.copy(camara.quaternion); ponerBarra(e.barra, e.vida / e.vidaMax);
    if (e.jefe) { $("jefeBarra").classList.toggle("oculto", d > 45); $("jefeNombre").textContent = `${e.def.nombre} · Nv ${e.nivel}`; $("jefeBarra").querySelector("i").style.width = (e.vida / e.vidaMax * 100) + "%"; }
  }
  audio.combate = enCombate;
  for (const p of [...proyectiles]) {
    p.obj.position.addScaledVector(p.dir, p.vel * dt); p.vida -= dt; p.obj.rotation.y += dt * 6;
    if (p.obj.position.distanceTo(J.pos.clone().add(new THREE.Vector3(0, 1, 0))) < 0.9) { herirJugador(p.dano, p.obj.position); p.vida = 0; }
    if (p.vida <= 0) { escena.remove(p.obj); proyectiles.splice(proyectiles.indexOf(p), 1); }
  }
}
// Efectos de luz: destello de la gema (sale de la palma) y chispa al impactar
const chispas = [], geoChispa = new THREE.TetrahedronGeometry(0.1), geoDestello = new THREE.IcosahedronGeometry(0.3, 0);
let chispasTotal = 0;
function nuevaChispa(p, geo, vel, vida, color, crece = true) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.copy(p); escena.add(m); chispas.push({ m, vel, vida, t: 0, crece });
}
// ── Combate 1 contra 1 (petición del usuario, v3): el gólem ataca en tres fases que se leen de lado y el explorador da un tajo de luz ──
// prep: se echa atrás, el núcleo se pone naranja y el suelo marca dónde caerá el puño · golpe: onda, polvo y daño en ese instante · reposo: encorvado y vulnerable.
const GOLEM = { prep: 0.9, golpe: 0.25, reposo: 1.4, radio: 2.5, delante: 2.7, clipGolpe: 1.48, critico: 1.5 };
const efectos = [];   // marcas en el suelo, ondas y tajos: mallas que viven un momento
const matEfecto = (color, op, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, ...extra });
const geoDisco = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), geoAro = new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), geoOnda = new THREE.RingGeometry(0.78, 1, 48).rotateX(-Math.PI / 2), geoPalma = new THREE.SphereGeometry(0.2, 12, 8), geoPolvo = new THREE.IcosahedronGeometry(0.22, 0);   // facetado, como el resto del mundo
function nuevoEfecto(tipo, geo, material, pos, vida, datos = {}) { const m = new THREE.Mesh(geo, material); m.position.copy(pos); m.renderOrder = 3; escena.add(m); const f = { tipo, m, t: 0, vida, op: material.opacity, ...datos }; efectos.push(f); return f; }
function prepararGolem(e) {
  e.fase = "prep"; e.faseT = 0; e.rot = Math.atan2(J.pos.x - e.pos.x, J.pos.z - e.pos.z);
  const x = e.pos.x + Math.sin(e.rot) * GOLEM.delante, z = e.pos.z + Math.cos(e.rot) * GOLEM.delante, y = Math.max(altura(x, z), e.pos.y) + 0.14;
  e.zona = new THREE.Vector3(x, y, z); const R = GOLEM.radio;
  nuevoEfecto("zona", geoDisco, matEfecto(0xe0402c, 0.28), e.zona, GOLEM.prep, { e, R }).m.scale.setScalar(R);
  nuevoEfecto("zona", geoAro, matEfecto(0xff6a48, 0.95), e.zona, GOLEM.prep, { e, R }).m.scale.setScalar(R);
  nuevoEfecto("zonaLlena", geoDisco, matEfecto(0xff8a4a, 0.42), e.zona.clone().setY(y + 0.02), GOLEM.prep, { e, R });   // se llena hasta el borde: cuando llega, cae el golpe
  audio.latido?.(0.9);
}
function golpeDeGolem(e) {
  const c = e.zona, R = GOLEM.radio; golpesGolem++;
  if (Math.hypot(J.pos.x - c.x, J.pos.z - c.z) < R + 0.25) herirJugador(e.def.dano * (1 + (e.nivel - 1) * 0.2), e.pos); else flotante(c.clone().setY(c.y + 1.6), "falla", "#cfe3ff");
  nuevoEfecto("onda", geoOnda, matEfecto(0xfff0c8, 1, { blending: THREE.AdditiveBlending }), c, 0.4, { R });
  nuevoEfecto("onda", geoOnda, matEfecto(0xffc27a, 0.8, { blending: THREE.AdditiveBlending }), c, 0.55, { R: R * 0.7 });
  nuevaChispa(c.clone().setY(c.y + 0.5), geoPalma, null, 0.2, 0xfff4cc); nuevaChispa(c.clone().setY(c.y + 0.5), geoDestello, null, 0.14, 0xffd9a0);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + Math.random() * 0.3, p = c.clone().add(new THREE.Vector3(Math.cos(a) * R * 0.45, 0.15, Math.sin(a) * R * 0.45));
    nuevoEfecto("polvo", geoPolvo, matEfecto(0xd8c8a4, 0.6), p, 0.5 + Math.random() * 0.25, { tam: 0.5 + Math.random() * 0.9, vel: new THREE.Vector3(Math.cos(a) * 3.2, 1.6 + Math.random() * 1.4, Math.sin(a) * 3.2) }); }
  audio.golpe(); audio.impacto(); temblor = 0.28;
}
// «Mareo» sobre la cabeza durante el reposo: tres luces que giran. Va colgado del propio gólem, así desaparece con él.
function mareoDeGolem(e) {
  if (!e.mareo) { e.mareo = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geoPalma, new THREE.MeshBasicMaterial({ color: 0xffe07a })); m.scale.setScalar(0.85); m.position.set(Math.cos(i * 2.1) * 0.8, 0, Math.sin(i * 2.1) * 0.8); e.mareo.add(m); } e.mareo.position.y = 3.3; e.obj.add(e.mareo); }
  e.mareo.visible = e.fase === "reposo"; e.mareo.rotation.y = e.t * 5;
}
// Al recibir un golpe el enemigo se enciende en blanco un instante (los materiales guardan su brillo propio para volver a él).
function parpadeoBlanco(e, encendido) {
  e.obj.traverse(o => { const m = o.material; if (!o.isMesh || !m || !m.emissive || m.userData.nucleo) return;
    if (!m.userData.emB) m.userData.emB = { c: m.emissive.clone(), i: m.emissiveIntensity };
    if (encendido) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 0.75; } else { m.emissive.copy(m.userData.emB.c); m.emissiveIntensity = m.userData.emB.i; } });
}
// Tajo de luz del explorador: media luna dorada en diagonal delante de él (se ve tanto de lado como desde atrás), que barre y se apaga.
const geoTajo = (() => { const N = 22, pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = (i / N - 0.5) * 2.5, w = 0.5 * Math.cos((i / N - 0.5) * Math.PI) ** 0.8, ro = 2.0, ri = ro - w * 1.25;
    pos.push(Math.sin(a) * ro, 0, Math.cos(a) * ro, Math.sin(a) * ri, 0, Math.cos(a) * ri * 0.94); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; })();
function tajoDeLuz(origen) {
  const p = J.pos.clone(); p.y += 1.1; const lado = J.destellos % 2 ? 1 : -1;   // alterna de un lado a otro
  for (const [col, op, esc] of [[0xffd75a, 0.95, 1], [0xfff6cf, 0.9, 0.86]]) { const f = nuevoEfecto("tajo", geoTajo, matEfecto(col, op, { blending: THREE.AdditiveBlending }), p, 0.24, { lado, esc });
    f.m.rotation.set(0, J.rot, 0); f.m.rotateZ(0.95 * lado); f.base = f.m.quaternion.clone(); }
  nuevaChispa(origen, geoPalma, null, 0.18, 0xfff0a8);
}
let golpesGolem = 0, temblor = 0;
const ejeY = new THREE.Vector3(0, 1, 0), qTajo = new THREE.Quaternion();
function actualizarEfectos(dt) {
  temblor = Math.max(0, temblor - dt);
  for (let i = efectos.length - 1; i >= 0; i--) {
    const f = efectos[i]; f.t += dt; const k = f.t / f.vida, m = f.m;
    if (k >= 1 || (f.e && (f.e.fase !== "prep" || !enemigos.includes(f.e)))) { escena.remove(m); m.material.dispose(); efectos.splice(i, 1); continue; }
    if (f.tipo === "zona") m.material.opacity = f.op * (0.75 + 0.25 * Math.sin(f.t * 16));
    else if (f.tipo === "zonaLlena") m.scale.setScalar(Math.max(0.01, f.R * k));
    else if (f.tipo === "onda") { m.scale.setScalar(f.R * (0.35 + k * 1.15)); m.material.opacity = f.op * (1 - k); }
    else if (f.tipo === "polvo") { f.vel.y -= 5 * dt; f.vel.multiplyScalar(1 - 2.2 * dt); m.position.addScaledVector(f.vel, dt); m.scale.setScalar(f.tam * (0.7 + k * 1.1)); m.rotation.x += dt * 4; m.material.opacity = f.op * (1 - k); }
    else if (f.tipo === "tajo") { m.quaternion.copy(f.base).multiply(qTajo.setFromAxisAngle(ejeY, (k * 1.1 - 0.75) * f.lado)); m.scale.setScalar(f.esc * (0.8 + 0.3 * k)); m.material.opacity = f.op * (1 - k * k); }
  }
}
function chispaDeGolpe(e) {
  const hacia = new THREE.Vector3(J.pos.x - e.pos.x, 0, J.pos.z - e.pos.z).normalize();
  const p = e.pos.clone().addScaledVector(hacia, e.jefe ? 1.6 : 0.55); p.y += e.jefe ? 1.8 : 0.95;
  nuevaChispa(p, geoPalma, null, 0.16, 0xfffbe0);
  for (let i = 0; i < 7; i++) { const a = Math.random() * Math.PI * 2, v = new THREE.Vector3(Math.cos(a), 0.4 + Math.random() * 0.9, Math.sin(a)).multiplyScalar(3 + Math.random() * 3).addScaledVector(hacia, 2); nuevaChispa(p, geoChispa, v, 0.2 + Math.random() * 0.08, 0xf2d060); }
  chispasTotal++;
}
function actualizarChispas(dt) {
  actualizarEfectos(dt);
  for (let i = chispas.length - 1; i >= 0; i--) {
    const c = chispas[i]; c.t += dt; const k = c.t / c.vida;
    if (k >= 1) { escena.remove(c.m); c.m.material.dispose(); chispas.splice(i, 1); continue; }
    if (c.vel) { c.vel.y -= 8 * dt; c.m.position.addScaledVector(c.vel, dt); c.m.rotation.x += dt * 20; c.m.scale.setScalar(1 - k * 0.7); }
    else c.m.scale.setScalar(0.6 + k * 1.8);
    c.m.material.opacity = 1 - k;
  }
}
function herirEnemigo(e, n, critico = false) {
  if (!enemigos.includes(e)) return;
  e.vida -= n; e.golpeT = 0.25; e.blancoT = 0.13; e.casa.set(e.pos.x, 0, e.pos.z); e.alerta = 8;
  flotante(e.pos.clone().add(new THREE.Vector3(0, e.jefe ? 3.2 : 1.8, 0)), "-" + Math.round(n) + (critico ? "!" : ""), critico ? "#ffd75a" : "#fff1d0", critico ? 28 : 22);   // sobre el enemigo, no bajo el HUD
  if (e.vida <= 0) matarEnemigo(e);
}

// Interacción (E / Y)
let interActual = null;
function buscarInteraccion() {
  let mejor = null, md = 2.8;
  for (const r of mundo.recursosCerca(J.pos.x, J.pos.z)) { if (!r.obj.visible) continue; const d = Math.hypot(r.x - J.pos.x, r.z - J.pos.z);
    if (d < md + (r.tipo === "madera" ? 0.6 : 0)) { md = d; mejor = { tipo: "recurso", r, texto: `${K("inter")} · Recoger ${NOMBRES[r.tipo].toLowerCase()}` }; } }
  for (const lg of mundo.lugaresCargados()) {
    const est = estL(lg.id);
    if (lg.tipo === "ruina" && lg.altar && !est.recogida) { const d = Math.hypot(lg.altar.x - J.pos.x, lg.altar.z - J.pos.z);
      if (d < 3.8) mejor = est.vencido ? { tipo: "reliquia", lg, texto: `${K("inter")} · Recoger la reliquia` } : { tipo: "info", texto: "Un guardián protege la reliquia" }; }
    else if (lg.tipo === "santuario") { const d = Math.hypot(lg.x - J.pos.x, lg.z - J.pos.z);
      if (d < 4.5) mejor = { tipo: "santuario", lg, texto: J.reliquias.size >= 4 && !J.victoria ? `${K("inter")} · Encender el Faro del Alba` : `${K("inter")} · Descansar en el santuario` }; }
    else if (lg.tipo === "campamento" && lg.figuraPos && !est.leido) { const d = Math.hypot(lg.figuraPos.x - J.pos.x, lg.figuraPos.z - J.pos.z);
      if (d < 3.6) mejor = { tipo: "campamento", lg, texto: `${K("inter")} · Hablar con la figura (${FACCIONES[lg.faccion].nombre})` }; }
  }
  return mejor;
}
function interactuar() {
  const it = interActual; if (!it || it.tipo === "info") return;
  H.disparar("interactuar");
  if (it.tipo === "recurso") {
    const r = it.r;
    const n = r.tipo === "madera" || r.tipo === "piedra" ? 2 : 1 + (Math.random() < 0.4 ? 1 : 0); J.inv[r.tipo] += n; r.obj.visible = false; mundo.recogidos.add(r.k);
    for (const ch of mundo.chunks.values()) { const i = ch.solidos.findIndex(s => Math.abs(s.x - r.x) < 0.01 && Math.abs(s.z - r.z) < 0.01); if (i >= 0) ch.solidos.splice(i, 1); }
    audio.recoger(); flotante(J.pos.clone().add(new THREE.Vector3(0, 2, 0)), `+${n} ${NOMBRES[r.tipo]}`, "#7fe0e8"); ganarXp(2);
  } else if (it.tipo === "reliquia") {
    const lg = it.lg, est = estL(lg.id); est.recogida = true; J.reliquias.add(lg.bioma); J.inv.piedra += 2; ganarXp(100); audio.descubrir();
    anotar(`Recogí la reliquia de ${BIOMAS[lg.bioma].nombre}.`);
    if (!darLore(lg.faccion, Math.floor(Math.abs(lg.cx * 3 + lg.cz)) % 4)) aviso("Reliquia conseguida", `${BIOMAS[lg.bioma].nombre} · ${J.reliquias.size}/4`);
    chat(null, `Reliquia de <b>${BIOMAS[lg.bioma].nombre}</b> (${J.reliquias.size}/4). Los santuarios la reconocen.`);
  } else if (it.tipo === "santuario") {
    const lg = it.lg, est = estL(lg.id); est.activo = true;
    J.respawn = { x: lg.x + 2.5, z: lg.z + 2.5 }; J.vida = J.vidaMax; J.res = J.resMax; J.cant = J.cantMax; audio.recoger();
    mundo.revelar(lg.x, lg.z, 170); pintarMapaGrande(); anotar(`Descansé en ${lg.nombre}: el mapa se reveló alrededor.`);
    chat(null, "Descansas junto a la luz. <b>Punto de reaparición guardado</b> y mapa revelado.");
    if (J.reliquias.size >= 4 && !J.victoria) { J.victoria = true; anotar("Encendí el Faro del Alba."); setTimeout(() => finPartida(true), 1200); }
  } else if (it.tipo === "campamento") {
    const lg = it.lg, est = estL(lg.id); est.leido = true; audio.recoger();
    const lleno = !darLore(lg.faccion, Math.floor(Math.abs(lg.cx * 5 + lg.cz * 2)) % 4); if (lleno) aviso("Campamento abandonado", "Ya conoces todo lo que esta facción dejó escrito");
    for (const k of ["madera", "fibra", "cristal"]) { const n = 1 + Math.floor(Math.random() * 2); J.inv[k] += n; }
    flotante(J.pos.clone().add(new THREE.Vector3(0, 2, 0)), "+ recursos", "#7fe0e8"); ganarXp(40);
  }
}
// Animación y estado de los lugares cargados
function actualizarLugares(dt) {
  for (const lg of mundo.lugaresCargados()) {
    const d = Math.hypot(lg.x - J.pos.x, lg.z - J.pos.z), est = estL(lg.id);
    lg.obj.userData.anim?.(tJuego, est.activo || !!J.lugares[lg.id]);
    if (lg.tipo === "ruina" && lg.reliquiaObj) { lg.reliquiaObj.visible = !est.recogida; lg.reliquiaObj.userData.anim?.(tJuego); }
    if (lg.figura) { lg.figura.userData.anim?.(tJuego); if (d < 12) { let a = Math.atan2(J.pos.x - lg.figura.position.x, J.pos.z - lg.figura.position.z) - lg.figura.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); lg.figura.rotation.y += a * Math.min(1, dt * 3); } }
    if (lg.hoguera) { const f = lg.hoguera.getObjectByName("llama"); if (f) f.scale.y = 1 + Math.sin(tJuego * 12 + lg.x) * 0.2; }
    if (lg.tipo === "santuario" && J.victoria && !lg.faro) { lg.faro = true; const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 160, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xf2d060, transparent: true, opacity: 0.35, fog: false, depthWrite: false })); haz.position.y = 80; lg.obj.add(haz); }
    poblarLugar(lg, est, d);
  }
}

// ------------------------------------------------------------ BUCLE
const reloj = new THREE.Clock(); let biomaPrevio = "bosque", tHud = 0, tLugar = 0, tRevela = 0, tAmbiente = 60;
const vTmp = new THREE.Vector3();
let cuevaK = 0, enCueva = false;
let tFot = 16, velocidadPrueba = 1, congelado = false;   // `congelado`: gancho de prueba para fotografiar un instante exacto (se sigue pintando, no avanza)
function paso() {
  requestAnimationFrame(paso);
  const dt = Math.min(0.05, reloj.getDelta());
  const m = leerMando(dt);
  manejarEntradaGlobal(m);
  mantenerFoco();
  if (estado === "jugando" && !ventana) { if (!congelado) actualizarJuego(dt, m); }
  else if (estado === "fin") H.animar(null, null); // la animación de muerte o victoria sigue en la pantalla final
  // Cámara rápida para las pruebas (gancho `juego.velocidad`, 1 por defecto): se repite el paso del juego con el mismo dt, sin volver a contar
  // las pulsaciones. Una prueba automática no necesita jugar a ritmo humano.
  if (velocidadPrueba > 1) { const m2 = { ...m, nuevo: [] }; for (let i = 1; i < velocidadPrueba; i++) { pulsado.clear(); raton.clic = false; accionTactil.clear();
    if (estado === "jugando" && !ventana) actualizarJuego(dt, m2); actualizarAmbiente(dt); } }
  else if (estado === "titulo" || estado === "carga") { cam.yaw += dt * 0.05; }
  actualizarCamara(dt, m);
  actualizarAmbiente(dt);
  mundo.animar(performance.now() / 1000, J ? J.pos.x : 0, J ? J.pos.z : 0);
  tFot = tFot * 0.95 + dt * 1000 * 0.05;
  heroe.visible = estado !== "titulo" && estado !== "carga" && heroe.visible;
  for (const p of [...particulas]) { p.vida -= dt; p.pos.y += dt * 1.2; vTmp.copy(p.pos).project(camara);
    p.div.style.left = ((vTmp.x + 1) / 2 * innerWidth) + "px"; p.div.style.top = ((1 - vTmp.y) / 2 * innerHeight) + "px"; p.div.style.opacity = Math.min(1, p.vida * 2);
    if (p.vida <= 0 || vTmp.z > 1) { p.div.remove(); particulas.splice(particulas.indexOf(p), 1); } }
  if (avisoT > 0) { avisoT -= dt; if (avisoT <= 0) $("aviso").style.opacity = 0; }
  post.activo = (window.opcionesJuego?.gradacion ?? 1) >= 0.5; post.uniforms.uFrio.value = tinteFrio; post.uniforms.uGris.value = (clima.tipo === "lluvia" ? 0.22 : clima.tipo === "nevada" ? 0.12 : 0) * fClima;
  post.pintar(escena, camara);
  pulsado.clear(); raton.clic = false; accionTactil.clear();
}
function manejarEntradaGlobal(m) {
  const P = (c) => pulsado.has(c), N = (i) => m.nuevo[i];
  if (P("KeyN") || N(11)) alternarMudo();
  const atras = P("Escape") || N(1);
  const hayCapa = !!capaActiva();
  if (estado === "jugando") {
    if (P("Escape") || P("KeyP") || N(9) || accionTactil.has("pausa")) { if (ventana) cerrarVentana(); else pausar(true); return; }
    if (N(1) && ventana) { cerrarVentana(); return; }
    if (P("KeyI") || P("Tab") || N(8) || accionTactil.has("inv")) abrirVentana("inventario");
    else if (P("KeyM") || (!ventana && N(12)) || accionTactil.has("mapa")) abrirVentana("mapaGrande");
    else if (P("KeyJ") || (!ventana && N(13)) || accionTactil.has("diario")) abrirVentana("diario");
  } else if (estado === "pausa") {
    if (P("KeyP") || N(9) || atras) { if (!$("pControles").classList.contains("oculto")) mostrar("pControles", false); else pausar(false); return; }
  } else if (estado === "titulo") {
    if (atras) { mostrar("pControles", false); mostrar("pCreditos", false); }
    else if (N(9) && !hayCapa) empezar();
    else if (N(9)) { mostrar("pControles", false); mostrar("pCreditos", false); }
  }
  if (hayCapa && (estado !== "jugando" || ventana)) {
    let dir = m.nav; if (P("ArrowUp") || P("ArrowLeft")) dir = -1; if (P("ArrowDown") || P("ArrowRight")) dir = 1;
    if (dir) navegarMenu(dir);
    if (P("Enter") || P("NumpadEnter") || N(0)) aceptarMenu();
  }
}
function actualizarJuego(dt, m) {
  tJuego += dt; horaDia = (horaDia + dt / CICLO) % 1; avanzarTiempo(dt);
  // Cámara con ratón / mando / táctil
  cam.yaw -= raton.dx * 0.0032; cam.pitch = Math.min(1.1, Math.max(-0.25, cam.pitch + raton.dy * 0.0028)); raton.dx = raton.dy = 0;
  cam.yaw -= m.cx * dt * 2.6; cam.pitch = Math.min(1.1, Math.max(-0.25, cam.pitch + m.cy * dt * 2));
  cam.dist = Math.min(11, Math.max(3.5, cam.dist + m.zoom * dt * 5));
  if (teclas.has("ArrowLeft")) cam.yaw += dt * 2.2; if (teclas.has("ArrowRight")) cam.yaw -= dt * 2.2;
  // Movimiento relativo a la cámara
  let ix = 0, iz = 0;
  if (teclas.has("KeyW")) iz += 1; if (teclas.has("KeyS")) iz -= 1; if (teclas.has("KeyA")) ix += 1; if (teclas.has("KeyD")) ix -= 1;
  // Con teclado se anda por defecto y se corre manteniendo Mayús (petición del usuario)
  let conTeclas = false;
  { const kl = Math.hypot(ix, iz); conTeclas = kl > 0; if (kl > 0) { const k = (teclas.has("ShiftLeft") || teclas.has("ShiftRight") ? 1 : 0.5) / kl; ix *= k; iz *= k; } }
  ix -= m.mx + tactil.mx; iz -= m.my + tactil.my;
  const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  let dx = fx * iz + fz * ix, dz = fz * iz - fx * ix;
  const h = altura(J.pos.x, J.pos.z), b = bioma(J.pos.x, J.pos.z), nadando = h < -0.7, nivelCharca = mundo.hielo(J.pos.x, J.pos.z) !== null ? null : agua(J.pos.x, J.pos.z), enCienaga = (b === "pantano" && h < 0.42) || (nivelCharca !== null && h < nivelCharca - 0.08);
  const agotado = J.res <= 0.5; if (agotado) J.agotado = true; else if (J.res > 18) J.agotado = false;
  // Con stick (mando o táctil) hay margen: empieza a correr por encima de 0,6 y, una vez corriendo, no vuelve a andar hasta bajar de 0,3 (antes, al girar el stick, cruzaba el límite y andaba)
  const corre = l > (J.corriendo && !conTeclas ? 0.3 : 0.6) && !J.agotado; J.corriendo = corre;
  let vel = 6.2 * (J.equipo.botas ? 1.2 : 1) * (nadando ? 0.55 : enCienaga ? 0.72 : 1) * (corre ? (window.opcionesJuego?.correr ?? 1) : 0.62 * (window.opcionesJuego?.andar ?? 1.15) / (l > 0.3 ? l : 1)); // al andar la velocidad no depende de cuánto se incline (antes iba a la mitad con teclado); // velocidades ajustables en Opciones (tecla O)
  const P = (c) => pulsado.has(c);
  // Acciones
  if ((P("Space") || m.nuevo[0] || accionTactil.has("saltar")) && J.enSuelo && !nadando) { J.vy = 7.5; J.enSuelo = false; }
  if ((raton.clic || m.nuevo[2] || P("KeyF") || accionTactil.has("atacar")) && !nadando && J.rodarT < 0) {
    if (J.ataqueT < 0 && J.res >= 5) { J.ataqueT = 0; J.golpeado = false; J.res -= 5; audio.destello(); }
  }
  if ((P("KeyC") || m.nuevo[1] || accionTactil.has("esquivar")) && J.rodarT < 0 && J.res >= 20 && !nadando) {
    J.rodarT = 0; J.res -= 20; J.invul = 0.5; audio.esquiva(); if (l > 0.1) J.rot = Math.atan2(dx, dz);
  }
  if ((P("KeyQ") || m.nuevo[4] || accionTactil.has("usar")) && J.cant > 0 && J.res < J.resMax - 5) { J.cant--; J.res = Math.min(J.resMax, J.res + 60); audio.recoger(); flotante(J.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), "+resistencia", "#7fe0e8"); $("barraRapida").querySelectorAll("em")[0].textContent = J.cant; }
  interActual = buscarInteraccion();
  $("interaccion").classList.toggle("oculto", !interActual); if (interActual) $("interaccion").textContent = interActual.texto;
  if (P("KeyE") || m.nuevo[3] || accionTactil.has("inter")) interactuar();

  let estadoAnim = "reposo"; const antX = J.pos.x, antZ = J.pos.z;
  if (J.rodarT >= 0) { J.rodarT += dt; const p = J.rodarT / 0.5; J.pos.x += Math.sin(J.rot) * 11 * dt; J.pos.z += Math.cos(J.rot) * 11 * dt; estadoAnim = "rodar"; if (p >= 1) J.rodarT = -1; }
  else {
    const frenado = J.ataqueT >= 0 ? 0.25 : 1;
    if (l > 0.05) { J.pos.x += dx * vel * dt * frenado; J.pos.z += dz * vel * dt * frenado; const objetivo = Math.atan2(dx, dz); let dd = objetivo - J.rot; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); J.rot += dd * Math.min(1, dt * 12); estadoAnim = corre ? "correr" : "andar"; }
  }
  // Colisiones con árboles, rocas, cristales y lugares
  for (const s of mundo.solidosCerca(J.pos.x, J.pos.z)) { const ddx = J.pos.x - s.x, ddz = J.pos.z - s.z, d = Math.hypot(ddx, ddz), r = s.r + 0.35;
    if (d < r && d > 0.001) { J.pos.x = s.x + ddx / d * r; J.pos.z = s.z + ddz / d * r; } }
  // Pendientes (v2): no se sube por laderas de más de ~48° ni se atraviesan paredes en el aire; en una ladera así, se resbala
  { const PEND = 1.12, h0 = altura(antX, antZ), sube = (x, z) => { const d = Math.hypot(x - antX, z - antZ); if (d < 1e-5) return false; if (!J.enSuelo) return altura(x, z) - J.pos.y > 0.55; const k = 0.6 / d; return (altura(antX + (x - antX) * k, antZ + (z - antZ) * k) - h0) / 0.6 > PEND; };
    if ((J.pos.x !== antX || J.pos.z !== antZ) && sube(J.pos.x, J.pos.z)) { if (!sube(J.pos.x, antZ)) J.pos.z = antZ; else if (!sube(antX, J.pos.z)) J.pos.x = antX; else { J.pos.x = antX; J.pos.z = antZ; } }
    if (J.enSuelo && !nadando) { const e = 0.7, gx = (altura(J.pos.x + e, J.pos.z) - altura(J.pos.x - e, J.pos.z)) / (2 * e), gz = (altura(J.pos.x, J.pos.z + e) - altura(J.pos.x, J.pos.z - e)) / (2 * e), g = Math.hypot(gx, gz);
      if (g > PEND + 0.1) { J.pos.x -= gx / g * 5.5 * dt; J.pos.z -= gz / g * 5.5 * dt; J.resbala = true; } else J.resbala = false; } }
  // Gravedad
  const suelo = Math.max(mundo.sueloMalla(J.pos.x, J.pos.z), mundo.hielo(J.pos.x, J.pos.z) ?? -99, -0.95); // v3: sobre una charca helada se anda por el hielo // el suelo que se ve, no la fórmula: así los pies y la sombra coinciden en las laderas
  J.vy -= 22 * dt; J.pos.y += J.vy * dt;
  if (J.pos.y <= suelo) { if (!J.enSuelo && J.vy < -23) herirJugador(Math.round((-J.vy - 23) * 4 + 6)); /* daño de caída solo a partir de unos 12 m */ J.pos.y = suelo; J.vy = 0; J.enSuelo = true; }
  else if (J.pos.y > suelo + 0.25) J.enSuelo = false;
  if (!J.enSuelo && J.rodarT < 0) estadoAnim = J.vy > 0 ? "saltar" : "caer";
  // Destello de la gema: cono corto delante, con luz que sale de la palma
  if (J.ataqueT >= 0) {
    J.ataqueT += dt; estadoAnim = "destello";
    if (J.ataqueT < 0.15) { J.pos.x += Math.sin(J.rot) * 2.2 * dt; J.pos.z += Math.cos(J.rot) * 2.2 * dt; }   // paso adelante con el tajo
    if (J.ataqueT > 0.15 && !J.golpeado) { J.golpeado = true; J.destellos++;
      const dmg = danoDestello(), alc = alcanceDestello(), dirV = new THREE.Vector3(Math.sin(J.rot), 0, Math.cos(J.rot)); let toco = false;
      tajoDeLuz(H.palma());
      for (const e of [...enemigos]) { const ex = e.pos.x - J.pos.x, ez = e.pos.z - J.pos.z, d = Math.hypot(ex, ez), alcE = alc + (e.jefe ? 1.4 : 0);
        let ang = Math.atan2(ex, ez) - J.rot; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
        if (d < alcE && Math.abs(ang) < 0.95) { const critico = e.fase === "reposo";   // el gólem en reposo es vulnerable
          chispaDeGolpe(e); herirEnemigo(e, dmg * (0.9 + Math.random() * 0.2) * (critico ? GOLEM.critico : 1), critico); toco = true;
          if (enemigos.includes(e) && d > 0.01) { const kb = e.jefe ? 0.22 : 0.5; e.pos.x += ex / d * kb; e.pos.z += ez / d * kb; } } }
      if (toco) audio.impacto(); }
    if (J.ataqueT > 0.45) J.ataqueT = -1;
  }
  // Resistencia: correr, nadar y el calor del desierto la gastan
  J.invul -= dt;
  const calor = b === "desierto" && !esNoche() && !nadando;
  const reposando = J.ataqueT < 0 && J.rodarT < 0;
  J.res += dt * ((reposando && !corre ? (calor ? 4 : 14) : 0) - (corre && l > 0.05 ? 2.5 : 0) - (nadando ? 4 : 0));
  J.res = Math.max(0, Math.min(J.resMax, J.res));
  if (nadando && J.res <= 0) { J.nadoT += dt; if (J.nadoT > 2) { J.nadoT = 0; herirJugador(3); } }
  // Agua: rellena la cantimplora
  if (nadando || enCienaga) { J.aguaT += dt; if (J.aguaT > 2 && J.cant < J.cantMax) { J.aguaT = 0; J.cant++; audio.recoger(); chat(null, "Rellenas la cantimplora en el agua."); } }
  if (estado !== "jugando") return;
  // Pasos
  if ((estadoAnim === "andar" || estadoAnim === "correr") && J.enSuelo) { J.pasoT -= dt; if (J.pasoT < 0) { J.pasoT = estadoAnim === "correr" ? 0.3 : 0.42; audio.paso(nadando || enCienaga ? "agua" : b === "desierto" ? "arena" : b === "pantano" ? "barro" : "hierba"); } }
  // Héroe
  heroe.visible = !(J.invul > 0 && J.rodarT < 0 && Math.floor(tJuego * 20) % 2);
  heroe.position.copy(J.pos); if (nadando) heroe.position.y = -0.95; heroe.rotation.y = J.rot;
  H.animar(nadando && estadoAnim !== "reposo" ? "nadar" : estadoAnim, tJuego, estadoAnim === "destello" ? { progreso: Math.min(1, J.ataqueT / 0.45) } : estadoAnim === "rodar" ? { progreso: Math.min(1, J.rodarT / 0.5) } : {});
  // Gema de luz flotando delante de la palma durante el destello
  gemaObj.visible = J.ataqueT >= 0;
  if (gemaObj.visible) { gemaObj.position.copy(H.palma());   // pequeña y en la mano: de ella nace el tajo
    gemaObj.userData.anim?.(tJuego); }
  actualizarChispas(dt);
  sombraBlob.position.set(J.pos.x, Math.max(mundo.sueloMalla(J.pos.x, J.pos.z), 0) + 0.05, J.pos.z); sombraBlob.visible = !J.enSuelo;
  // Mundo y descubrimientos
  mundo.actualizar(J.pos.x, J.pos.z);
  tRevela -= dt; if (tRevela < 0) { tRevela = 0.5; mundo.revelar(J.pos.x, J.pos.z, 30); }
  if (b !== biomaPrevio) { biomaPrevio = b; aviso(BIOMAS[b].nombre, J.biomasVistos.has(b) ? "" : "Región descubierta · +30 XP"); audio.bioma = b;
    if (!J.biomasVistos.has(b)) { J.biomasVistos.add(b); ganarXp(30); audio.descubrir(); anotar(`Descubrí ${BIOMAS[b].nombre}.`); } }
  actualizarClima(dt, b);
  generarEnemigos(dt); actualizarEnemigos(dt); actualizarLugares(dt);
  tLugar -= dt; if (tLugar < 0) { tLugar = 0.25; for (const Hh of hitosCerca(J.pos.x, J.pos.z, 24)) descubrirHito(Hh); for (const L of lugaresCerca(J.pos.x, J.pos.z, 1)) if (!J.lugares[L.id] && Math.hypot(L.x - J.pos.x, L.z - J.pos.z) < 24) descubrirLugar(L); }
  tAmbiente -= dt; if (tAmbiente < 0) { tAmbiente = 70 + Math.random() * 40; chat(null, AMBIENTE[b][Math.floor(Math.random() * AMBIENTE[b].length)]); }
  // Botín flotante (vaivén) y recogida automática
  for (const bt of [...botin]) { bt.t += dt; bt.obj.position.y = bt.base + Math.sin(bt.t * 3) * 0.15; bt.obj.rotation.y += dt * 2;
    const d = bt.obj.position.distanceTo(J.pos.clone().setY(J.pos.y + 0.6));
    if (d < 4) bt.obj.position.lerp(J.pos.clone().setY(J.pos.y + 0.8), dt * 6);
    if (d < 1) { J.inv[bt.tipo]++; audio.recoger(); escena.remove(bt.obj); botin.splice(botin.indexOf(bt), 1); } }
  // Brújula dorada: late (visual y sonido) más rápido cuanto más cerca está el lugar sin descubrir
  objBrujula = objetivoBrujula();
  if (objBrujula) { brujT -= dt; if (brujT <= 0) { brujT = Math.min(2.2, Math.max(0.22, 0.2 + objBrujula.d / 220)); brujPulso = tJuego; audio.latido(Math.max(0, 1 - objBrujula.d / 300)); } }
  pintarBrujula();
  tHud -= dt; if (tHud < 0) { tHud = 0.15; actualizarHUD(); pintarMinimapa(); }
  miniT -= dt; if (miniT < 0 || Math.hypot(J.pos.x - miniCentro.x, J.pos.z - miniCentro.z) > 40) { miniT = 1; rehacerMiniFondo(); }
}
const AMBIENTE = {
  bosque: ["Las luces cian del bosque parpadean como si te siguieran.", "Un sendero de losas medio cubierto de musgo se pierde entre los troncos.", "Algo canta, muy arriba, entre las islas del cielo."],
  desierto: ["El cristal dorado devuelve el sol en mil destellos.", "Bajo la arena se adivinan muros de un templo enterrado.", "El calor te seca la garganta: la cantimplora ayuda."],
  pantano: ["El agua turquesa cubre tus botas. Todo avanza más despacio.", "Nenúfares y raíces: el pantano respira.", "Una luz pálida se mueve entre los juncos."],
  mar: ["La bruma lo borra todo a pocos pasos de la orilla.", "Islotes puntiagudos asoman entre la niebla.", "Nadar cansa: no te alejes de la costa."],
};
// Altura máxima del terreno alrededor de un punto: la malla es más tosca que la fórmula y en los cantiles se adelanta a ella
const techo = (x, z) => Math.max(altura(x, z), altura(x + 3, z), altura(x - 3, z), altura(x, z + 3), altura(x, z - 3));
function actualizarCamara(dt, m) {
  const objetivo = estado === "titulo" || estado === "carga" || !J ? new THREE.Vector3(0, altura(0, 0) + 2, 0) : J.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
  const dist = estado === "titulo" || estado === "carga" ? 26 : cam.dist;
  const cp = Math.cos(cam.pitch);
  const pos = objetivo.clone().add(new THREE.Vector3(-Math.sin(cam.yaw) * cp * dist, Math.sin(cam.pitch) * dist, -Math.cos(cam.yaw) * cp * dist));
  // La cámara no atraviesa el terreno (v2): si una ladera se interpone, primero sube y, si no basta, se acerca al jugador
  if (J && estado !== "titulo" && estado !== "carga") { const base = pos.clone(); let hecho = false;
    for (const k of [1, 0.72, 0.5, 0.32]) { pos.lerpVectors(objetivo, base, k); pos.y = Math.max(pos.y, techo(pos.x, pos.z) + 0.8); let libre = true;
      for (let i = 1; i < 7 && libre; i++) { const q = i / 7, px = objetivo.x + (pos.x - objetivo.x) * q, py = objetivo.y + (pos.y - objetivo.y) * q, pz = objetivo.z + (pos.z - objetivo.z) * q; if (altura(px, pz) + 0.35 > py) libre = false; }
      if (libre) { hecho = true; break; } }
    if (!hecho) { pos.lerpVectors(objetivo, base, 0.25); pos.y = Math.max(pos.y, objetivo.y + 1.2); } }
  const suelo = Math.max(J && estado === "jugando" ? techo(pos.x, pos.z) : altura(pos.x, pos.z), 0) + 0.7; if (pos.y < suelo) pos.y = suelo;
  if (J && estado !== "titulo" && estado !== "carga") for (const s of mundo.solidosCerca(pos.x, pos.z)) { const ddx = pos.x - s.x, ddz = pos.z - s.z, d = Math.hypot(ddx, ddz), r = s.r + 0.5; if (s.r > 1 && d < r && pos.y < altura(s.x, s.z) + 4) { const k = r / Math.max(d, 0.01); pos.x = s.x + ddx * k; pos.z = s.z + ddz * k; } } // la cámara no entra en rocas grandes
  camara.position.lerp(pos, estado === "jugando" ? Math.min(1, dt * 14) : 1); camara.lookAt(objetivo);
  if (temblor > 0) camara.position.y += Math.sin(tJuego * 85) * temblor * 0.3;   // sacudida corta cuando el puño del gólem toca el suelo
}
const COL = { dia: new THREE.Color(0xdcd2b4), atard: new THREE.Color(0xeab98a), noche: new THREE.Color(0x0d1b28), cieloDia: new THREE.Color(0x84a4aa), cieloNoche: new THREE.Color(0x0a1420),
  mar: new THREE.Color(0x84a4aa), pantano: new THREE.Color(0x7ab8a8), cueva: new THREE.Color(0x070d14),
  paja: new THREE.Color(0xb59a58), gris: new THREE.Color(0x8a98a4), blanco: new THREE.Color(0xffffff),
  bosque: new THREE.Color(0xb4d2c4), desierto: new THREE.Color(0xf0d49a), frio: new THREE.Color(0xb4c8e4), fondo: new THREE.Color(0x9ab0b8) };
let desK = 0, bosK = 0, profK = 0, dirSol = new THREE.Vector3(0, 1, 0);
let nieblaNear = 60, nieblaFar = 150, marK = 0, panK = 0;
function actualizarAmbiente(dt) {
  const ang = (horaDia - 0.25) * Math.PI * 2; const alt = Math.sin(ang) - 0.2 * tinteFrio; // >0 de día; en la estación fría el sol va más bajo: días más cortos y sombras más largas
  const dia = Math.min(1, Math.max(0, alt * 2.2 + 0.25)); const atard = Math.max(0, 1 - Math.abs(alt) * 3.5) * dia;
  const centro = J ? J.pos : new THREE.Vector3();
  // Bioma y cueva (con suavizado)
  let bz = "bosque"; enCueva = false;
  if (J && estado !== "titulo") { bz = bioma(J.pos.x, J.pos.z); for (const lg of mundo.lugaresCargados()) if (lg.tipo === "cueva" && Math.hypot(lg.x - J.pos.x, lg.z - J.pos.z) < 9) enCueva = true; }
  const kk = Math.min(1, dt * 2.5);
  cuevaK += ((enCueva ? 1 : 0) - cuevaK) * Math.min(1, dt * 3); marK += ((bz === "mar" ? 1 : 0) - marK) * kk; panK += ((bz === "pantano" ? 1 : 0) - panK) * kk; desK += ((bz === "desierto" ? 1 : 0) - desK) * kk; bosK += ((bz === "bosque" ? 1 : 0) - bosK) * kk;
  profK += ((J && estado !== "titulo" ? profundidad(J.pos.x, J.pos.z) : 0) - profK) * kk;
  // v3: sol bajo (más aún en la estación fría) para sombras largas
  const altoSol = Math.max(7, alt * (46 - 14 * tinteFrio));
  sol.position.set(centro.x + Math.cos(ang) * 70, centro.y + altoSol, centro.z + 34); sol.target.position.copy(centro);
  sol.intensity = (0.2 + dia * 3.0) * (1 - 0.88 * cuevaK) * (1 - 0.6 * fClima); sol.color.setHex(atard > 0.3 ? 0xffb878 : tinteFrio > 0.5 ? 0xffc48a : 0xffd9a4); // ámbar
  dirSol.set(Math.cos(ang) * 70, alt * (46 - 14 * tinteFrio), 34).normalize();
  // v3: agua (reflejo del cielo, hielo en la estación fría) y color de la hierba según la estación
  uAgua.uT.value = performance.now() / 1000; uAgua.uFrio.value = tinteFrio; uAgua.uLuz.value = 0.28 + 0.72 * dia; uAgua.uCielo.value.copy(escena.fog.color).lerp(COL.cieloDia, 0.35);
  matHierba.color.setHex(0x5a9a3c).lerp(COL.paja, tinteFrio);
  hemi.intensity = (0.42 + dia * 0.78) * (1 - 0.78 * cuevaK) * (1 + 0.15 * fClima); // con lluvia o nieve, más luz difusa y menos sol
  // Bruma teñida por bioma y por estación; en el fondo de simas y cañones, más espesa y fría
  escena.fog.color.copy(COL.noche).lerp(COL.dia, dia).lerp(COL.bosque, bosK * 0.45 * dia).lerp(COL.desierto, desK * 0.6 * dia).lerp(COL.frio, tinteFrio * 0.55 * dia).lerp(COL.desierto, (clima.tipo === "calima" ? 0.5 : 0) * fClima * dia).lerp(COL.gris, (clima.tipo === "lluvia" ? 0.5 : clima.tipo === "nevada" ? 0.3 : 0) * fClima).lerp(COL.atard, atard * 0.6).lerp(COL.mar, marK * 0.55).lerp(COL.pantano, panK * 0.45 * dia).lerp(COL.fondo, profK * 0.5 * dia).lerp(COL.cueva, cuevaK);
  escena.background.copy(escena.fog.color);
  fClima += ((clima.tipo ? 1 : 0) - fClima) * Math.min(1, dt * 0.8);
  matNieblaBaja.opacity = (0.16 + 0.2 * tinteFrio + 0.22 * Math.max(0, 1 - Math.abs(horaDia - 0.27) / 0.09)) * (0.35 + 0.65 * dia) * (1 - cuevaK); matNieblaBaja.color.copy(escena.fog.color).lerp(COL.blanco, 0.35);
  const kClima = clima.tipo === "calima" ? 0.45 : clima.tipo === "nevada" ? 0.42 : 0.36, kFrio = 1 - 0.2 * tinteFrio; // la niebla fría es más densa; la lluvia, la nevada y la calima la acercan
  const nT = kFrio * (1 - kClima * fClima) * (marK > 0.5 ? 40 : panK > 0.5 ? 55 : 80) * (1 - cuevaK * 0.85) * (1 - profK * 0.45), fT = kFrio * (1 - kClima * fClima) * (marK > 0.5 ? 230 : panK > 0.5 ? 270 : 380) * (1 - cuevaK * 0.85) * (1 - profK * 0.3);
  nieblaNear += (nT - nieblaNear) * kk; nieblaFar += (fT - nieblaFar) * kk; escena.fog.near = nieblaNear; escena.fog.far = nieblaFar;
  cieloMat.color.copy(COL.cieloNoche).lerp(new THREE.Color(1, 1, 1), 0.25 + dia * 0.75).multiplyScalar(1 - 0.85 * cuevaK);
  cupula.material.color.copy(COL.cieloNoche).lerp(COL.cieloDia, dia).multiplyScalar(1 - 0.85 * cuevaK);
  matNieblaCharca.opacity = Math.max(0, 1 - Math.abs(horaDia - 0.26) / 0.07) * 0.42 * (1 - cuevaK); // bruma sobre las charcas al amanecer
  ambiente.actualizar(dt, { clima: clima.tipo, camara, centro, viento: mundo.viento, dia, alturaSol: alt, dirSol, bioma: bz, fria: tinteFrio > 0.5, hojas: Math.max(0, Math.min(1, hojasT / 30)), activo: !!J && estado !== "titulo" && estado !== "carga", cueva: cuevaK > 0.5 });
  cielo.position.set(camara.position.x, (cielo.userData.alto || 400) * 0.36 - 20, camara.position.z); cupula.position.copy(camara.position);
  mar.position.x = Math.round(centro.x / 15) * 15; mar.position.z = Math.round(centro.z / 15) * 15;
  const p = marGeo.attributes.position, t = performance.now() / 1000;
  for (let i = 0; i < p.count; i++) { const x = marBase[i * 3] + mar.position.x, z = marBase[i * 3 + 2] + mar.position.z; p.setY(i, Math.sin(x * 0.15 + t) * 0.18 + Math.cos(z * 0.12 + t * 0.8) * 0.18); }
  p.needsUpdate = true; marGeo.computeVertexNormals();
  // La gema de luz alumbra de noche y en las cuevas
  const quiere = J && estado !== "titulo" && (esNoche() || cuevaK > 0.1) ? (5 + 7 * cuevaK) * potenciaLuz() : 0;
  luzJugador.intensity += (quiere - luzJugador.intensity) * Math.min(1, dt * 4); luzJugador.distance = J ? 14 * potenciaLuz() + 6 * cuevaK : 14;
  if (J) luzJugador.position.copy(J.pos).add(new THREE.Vector3(0, 2.2, 0));
}

// ------------------------------------------------------------ ARRANQUE
async function arrancar() {
  const carga = $("carga"), barra = carga.querySelector(".barra i"), txt = $("cargaTexto");
  carga.style.backgroundImage = `linear-gradient(rgba(13,27,40,.55),rgba(13,27,40,.55)), url(${KEY_ART})`;
  const [cieloImg, tituloImg0] = await Promise.all([cargarImagen("../subidos/fondo-cielo.png"), cargarImagen("../subidos/titulo.png")]);
  const tituloImg = tituloImg0 || await cargarImagen(KEY_ART);
  barra.style.width = "20%";
  aplicarCielo(cieloImg ? reducir(cieloImg, 4096) : texturaCieloCodigo());
  $("titulo").style.backgroundImage = tituloImg ? `url(${tituloImg.src})` : "none";
  J = nuevoJugador();
  let n = 0; while (mundo.actualizar(0, 0)) { n++; barra.style.width = (20 + n * 4) + "%"; await new Promise(r => setTimeout(r, 0)); }
  // Modelos: hay que esperar a que estén listos antes de permitir «Jugar»
  txt.textContent = "Preparando modelos…";
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  try { await Promise.race([Promise.all([precargarModelos((p) => { barra.style.width = (50 + p * 45) + "%"; }), H.listo || Promise.resolve()]), espera(45000)]); } catch (e) { console.warn("Modelos:", e); }
  barra.style.width = "100%";
  limpiarCacheDeco(); mundo.limpiar(true); while (mundo.actualizar(0, 0)) {} // con los modelos ya cargados, el decorado y los hitos se rehacen con ellos
  mostrar("carga", false); irTitulo(); J = null; pintarAyudas();
  reloj.getDelta();
}
paso(); arrancar();

// Ganchos para pruebas automáticas
const buscarLugar = (tipo, biomaId, rad = 12) => { const c = { x: J.pos.x, z: J.pos.z }; let m = null;
  for (const L of lugaresCerca(c.x, c.z, rad)) { if ((tipo && L.tipo !== tipo) || (biomaId && L.bioma !== biomaId)) continue; const d = Math.hypot(L.x - c.x, L.z - c.z); if (!m || d < m.d) m = { ...L, d }; } return m; };
function teletransportar(x, z) { J.pos.set(x, altura(x, z), z); J.vy = 0; while (mundo.actualizar(x, z)) {} J.pos.y = Math.max(mundo.sueloMalla(x, z), -0.95); rehacerMiniFondo(); }
window.juego = {
  congelar, guardarPartida, cargarPartida,
  // v2: tiempo del mundo, relieve, agua e hitos
  avanzarEstaciones(n = 1) { for (let i = 0; i < n; i++) { fase = Math.floor(fase) + 1; cambioDeEstacion(); } aplicarEstacion(true); while (mundo.actualizar(J.pos.x, J.pos.z)) {} },
  get ano() { return anoActual(); }, get estacion() { return esFria() ? "fria" : "verde"; }, get fase() { return fase; }, set fase(v) { fase = v; },
  etapa: (x, z, ano) => etapa(x, z, ano || anoActual()), aguaYSendas, charcaDe, charcaHelada, COTA_HIELO, hielo: (x, z) => mundo.hielo(x, z),
  get clima() { return clima.tipo; }, set clima(v) { clima.tipo = v || null; clima.forzado = !!v; clima.t = 9999; if (!v) clima.espera = 60; }, get post() { return post; }, get nieblaBaja() { return matNieblaBaja.opacity; },
  get aguaFrio() { return uAgua.uFrio.value; }, get manchasNiebla() { let n = 0; for (const ch of mundo.chunks.values()) ch.grupo.traverse(o => { if (o.material === matNieblaBaja) n++; }); return n; },
  get mechones() { let n = 0; for (const ch of mundo.chunks.values()) if (ch.hierba) n += ch.hierba.count; return n; }, agua, profundidad, hitosCerca, cotaNieve, get hitos() { return J ? J.hitos : {}; }, get hitosCargados() { return mundo.hitos.size; }, get islas() { return [...mundo.islas.values()].map(m => [m.position.x, m.position.y, m.position.z, m.scale.x]); },
  get pacifico() { return pacifico; }, set pacifico(v) { pacifico = v === "sin-aparecer" ? v : !!v; if (pacifico === true) limpiarEntidades(); }, // true: ningún enemigo; "sin-aparecer": no nacen solos, pero la prueba puede poner el suyo
  get congelado() { return congelado; }, set congelado(v) { congelado = !!v; },
  get velocidad() { return velocidadPrueba; }, set velocidad(v) { velocidadPrueba = Math.max(1, Math.min(10, Math.round(v) || 1)); },
  get msFotograma() { return tFot; }, get escena() { return escena; }, get viento() { return mundo.viento; }, get ambiente() { return ambiente; }, get aperturasMusica() { return audio.aperturas || 0; }, get nieblaLejos() { return escena.fog.far; },
  get diario() { return J ? J.diario : []; }, get llamadas() { return post.activo ? post.llamadas : renderer.info.render.calls; }, get triangulos() { return post.activo ? post.triangulos : renderer.info.render.triangles; },
  get estado() { return estado; }, get jugador() { return J; }, empezar, get enemigos() { return enemigos; }, get mundo() { return mundo; },
  teletransportar, herir: (n) => herirJugador(n), camara: cam, abrirVentana, cerrarVentana, finPartida, ganarXp, set hora(v) { horaDia = v; },
  get heroe() { return H; }, get chispas() { return chispasTotal; }, get golpesGolem() { return golpesGolem; }, get efectos() { return efectos.length; }, GOLEM, get destellos() { return J ? J.destellos : 0; }, herirEnemigo,
  ponerEnemigo(tipo, x, z) { return crearEntidadEnemiga(tipo, x, z, 1); },
  bioma, altura, objetivoBrujula, interactuar, get interaccion() { return interActual; },
  dar(k, n) { J.inv[k] = (J.inv[k] || 0) + n; },
  get ventana() { return ventana; }, get ultimoControl() { return ultimoControl; }, get padConectado() { return padConectado; },
  get lugares() { return lugaresCerca(J.pos.x, J.pos.z, 3); }, buscarLugar, estadoLugar: (id) => estL(id),
  irA(tipo, biomaId, dist = 6) { const L = buscarLugar(tipo, biomaId); if (!L) return null; const a = L.rot + 0.3; teletransportar(L.x + Math.cos(a) * dist, L.z + Math.sin(a) * dist); return L; },
  irAlLugar(L, dx = 4, dz = 4) { teletransportar(L.x + dx, L.z + dz); },
  descubrir(id) { for (const L of lugaresCerca(J.pos.x, J.pos.z, 4)) if (L.id === id) { descubrirLugar(L); return true; } return false; },
  darReliquia(b) { J.reliquias.add(b); },
  get guardian() { return enemigos.find(e => e.jefe) || null; }, guardianDe: (id) => enemigos.find(e => e.jefe && e.lugarId === id) || null,
  get porcentajeMapa() { return mundo.porcentaje(); }, get lore() { return J.lore.size; }, get victoria() { return J.victoria; },
  get textoAyuda() { return $("interaccion").textContent; }, get luz() { return luzJugador.intensity; }, get cuevaK() { return cuevaK; },
};
