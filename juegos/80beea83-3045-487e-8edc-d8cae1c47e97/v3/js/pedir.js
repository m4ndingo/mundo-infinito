// Tecla T: pedir un cambio al constructor sin salir del juego (fase 8a de Patatina).
// T (o Select mantenido en el mando) pausa, suelta el puntero y abre una caja de texto. El mensaje va a
// POST /api/juegos/<id>/mensaje; el estado se consulta cada 3 s en GET /api/juegos/<id>/mensaje/<req_id> y se muestra en una
// etiqueta discreta. Si el constructor está ocupado, la idea se apunta y se envía luego (fase 9p). Al llegar a «hecho» se guarda la partida en sessionStorage, se recarga la página y se recupera.
const [, ID, VERSION] = location.pathname.match(/\/juegos\/([^/]+)\/([^/]+)\//) || [];
const API = `/api/juegos/${ID}/mensaje`, CLAVE = `partida-${ID}-${VERSION}`;
const J = () => window.juego;

const css = document.createElement("style");
css.textContent = `
#pedirCaja { position: fixed; left: 50%; bottom: 16%; transform: translateX(-50%); width: min(620px, 90vw); z-index: 60; background: rgba(16,26,44,.96); border: 2px solid #3d8d9b; border-radius: 12px; padding: 14px 16px; color: #e9e2d0; font: 15px "Trebuchet MS", sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.5); }
#pedirCaja h3 { margin: 0 0 8px; font-size: 16px; color: #8fe0e0; font-weight: 600; }
#pedirCaja textarea { width: 100%; box-sizing: border-box; height: 74px; resize: none; background: #0d1626; color: #f2ecd8; border: 1px solid #1f5366; border-radius: 8px; padding: 8px; font: inherit; outline: none; }
#pedirCaja textarea:focus { border-color: #58e0d8; }
#pedirCaja .fila { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; gap: 12px; }
#pedirCaja .fila small { flex: 1 1 auto; min-width: 0; line-height: 1.35; }
#pedirCaja .fila span { flex: 0 0 auto; display: flex; gap: 8px; white-space: nowrap; }
#pedirCaja small { color: #9fb0b8; }
#pedirCaja button { background: #e9cd9b; color: #1b2135; border: 0; border-radius: 8px; padding: 7px 16px; font: inherit; font-weight: 600; cursor: pointer; }
#pedirCaja button.sec { background: transparent; color: #9fb0b8; border: 1px solid #344a5a; }
#pedirEtq { position: fixed; left: 14px; bottom: 96px; z-index: 55; max-width: 46vw; background: rgba(16,26,44,.82); border: 1px solid #1f5366; border-radius: 999px; padding: 5px 12px; color: #cfe6e6; font: 13px "Trebuchet MS", sans-serif; pointer-events: none; transition: opacity .4s; }
#pedirEtq.error { border-color: #c0584a; color: #f0c0b0; }
#pedirIdeas { position: fixed; left: 14px; bottom: 130px; z-index: 55; background: rgba(16,26,44,.82); border: 1px solid #1f5366; border-radius: 999px; padding: 5px 12px; color: #e9cd9b; font: 13px "Trebuchet MS", sans-serif; display: none; pointer-events: none; }
#pedirIdeas.hay { pointer-events: auto; cursor: pointer; }
#pedirIdeas.enviar { border-color: #e9cd9b; }
#pedirToken { margin-top: 10px; border-top: 1px solid #344a5a; padding-top: 8px; font-size: 12.5px; color: #9fb0b8; }
#pedirToken input { margin-left: 6px; width: 190px; background: rgba(8,14,26,.7); color: #dfe9ea; border: 1px solid #344a5a; border-radius: 6px; padding: 3px 7px; font: inherit; }
#pedirToken small { display: block; margin-top: 4px; color: #e9cd9b; }
#pedirLista { display: none; margin-top: 12px; border-top: 1px solid #344a5a; padding-top: 8px; max-height: 34vh; overflow-y: auto; }
#pedirLista h4 { margin: 0 0 6px; font-size: 13.5px; color: #e9cd9b; font-weight: 600; }
#pedirLista ol { margin: 0; padding-left: 22px; } #pedirLista li { margin: 0 0 7px; font-size: 13.5px; line-height: 1.35; color: #dfe9ea; } #pedirLista li small { display: block; color: #9fb0b8; font-size: 12px; }
#pedirLista li .acc { display: flex; gap: 6px; margin-top: 3px; flex-wrap: wrap; }
#pedirCaja #pedirLista li .acc button { background: transparent; color: #cfe6e6; border: 1px solid #344a5a; border-radius: 6px; padding: 2px 9px; font-size: 12px; font-weight: 400; }
#pedirCaja #pedirLista li .acc button:hover { border-color: #e9cd9b; color: #e9cd9b; }
#pedirLista li textarea { width: 100%; min-height: 54px; box-sizing: border-box; margin-top: 2px; font-size: 13.5px; }
#pedirCaja p.aviso { margin: 0 0 8px; color: #e9cd9b; font-size: 13.5px; display: none; }
#pedirCaja button[data-a=enviarIdeas] { display: none; margin-top: 10px; width: 100%; }
.pedirAdj { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.pedirAdj:empty { display: none; }
.pedirAdj span { position: relative; display: inline-block; }
.pedirAdj img { height: 64px; max-width: 150px; border: 1px solid #3d8d9b; border-radius: 6px; display: block; background: #0d1626; object-fit: cover; }
.pedirAdj button { position: absolute; top: -7px; right: -7px; width: 20px; height: 20px; padding: 0 !important; border-radius: 50% !important; background: #c0584a !important; color: #fff !important; font-size: 12px !important; line-height: 20px; border: 0 !important; cursor: pointer; }
.pedirSoltar { outline: 2px dashed #58e0d8; outline-offset: 3px; }
#pedirCaja label.previa { display: flex; align-items: center; gap: 7px; margin-top: 8px; color: #cfe6e6; font-size: 13.5px; cursor: pointer; }
#pedirProp { position: fixed; inset: 0; z-index: 70; background: rgba(8,14,26,.88); display: none; flex-direction: column; align-items: center; justify-content: center; padding: 18px; color: #e9e2d0; font: 15px "Trebuchet MS", sans-serif; }
#pedirProp h3 { margin: 0 0 6px; font-size: 19px; color: #8fe0e0; font-weight: 600; }
#pedirProp p { margin: 0 0 10px; max-width: 900px; text-align: center; }
#pedirProp img { max-width: 96vw; max-height: 62vh; border: 2px solid #3d8d9b; border-radius: 10px; background: #d8d2c6; }
#pedirProp .fila { display: flex; gap: 10px; margin-top: 12px; align-items: center; flex-wrap: wrap; justify-content: center; }
#pedirProp button { background: #e9cd9b; color: #1b2135; border: 0; border-radius: 8px; padding: 8px 18px; font: inherit; font-weight: 600; cursor: pointer; }
#pedirProp button.sec { background: transparent; color: #cfe6e6; border: 1px solid #3d8d9b; }
#pedirProp textarea { width: min(620px, 90vw); height: 64px; resize: none; background: #0d1626; color: #f2ecd8; border: 1px solid #1f5366; border-radius: 8px; padding: 8px; font: inherit; outline: none; display: none; margin-top: 10px; }
#pedirProp small { color: #9fb0b8; margin-top: 8px; }`;
document.head.appendChild(css);

const caja = document.createElement("div"); caja.id = "pedirCaja"; caja.style.display = "none";
caja.innerHTML = `<h3>Pedir un cambio al constructor</h3><p class="aviso" data-e="ocupado">El constructor está ocupado: tu idea se apunta y la mandas luego</p><textarea maxlength="1500" placeholder="Escribe qué quieres cambiar del juego…"></textarea>
<div class="pedirAdj" data-e="adj"></div>
<label class="previa"><input type="checkbox" data-a="previa"> Enséñame antes una foto de cómo quedará y espera mi visto bueno</label>
<div class="fila"><small>Intro: enviar · Esc: cancelar<br>Ctrl+V o arrastrar: adjuntar imagen</small><span><button class="sec" data-a="cancelar">Cancelar</button> <button data-a="enviar">Enviar</button></span></div>
<div id="pedirLista"><h4></h4><ol></ol></div>
<button data-a="enviarIdeas"></button>
<div id="pedirToken"><label><span data-e="candado"></span> Token de administrador <input type="password" data-a="token" autocomplete="off" spellcheck="false" placeholder="opcional"></label><small data-e="sinToken"></small></div>`;
const etq = document.createElement("div"); etq.id = "pedirEtq"; etq.style.opacity = 0;
const etqIdeas = document.createElement("div"); etqIdeas.id = "pedirIdeas";
document.body.append(caja, etq, etqIdeas);
const area = caja.querySelector("textarea"), previa = caja.querySelector("[data-a=previa]");
// Token de administrador (fase 11b del servidor): cuando el juego publicado sea público, hablar con el constructor lo exige. Se guarda en este
// navegador y viaja en la cabecera X-Admin-Token; sin él, el servidor guarda el mensaje como idea. En local la cabecera se ignora.
const CLAVE_TOKEN = "patatina-admin-token", campoToken = caja.querySelector("[data-a=token]");
const leerToken = () => { try { return (localStorage.getItem(CLAVE_TOKEN) || "").trim(); } catch (e) { return ""; } };
const cabeceras = () => { const t = leerToken(); return { "Content-Type": "application/json", ...(t ? { "X-Admin-Token": t } : {}) }; };
const enLocal = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
function pintarToken() { const t = leerToken(); caja.querySelector("[data-e=candado]").textContent = t ? "🔒" : "🔓";
  caja.querySelector("[data-e=sinToken]").textContent = t || enLocal ? "" : "Sin token: si el juego es público, lo que mandes se guarda como idea."; }
campoToken.value = leerToken(); pintarToken();
campoToken.addEventListener("input", () => { try { const t = campoToken.value.trim(); if (t) localStorage.setItem(CLAVE_TOKEN, t); else localStorage.removeItem(CLAVE_TOKEN); } catch (e) {} pintarToken(); });
prepararAdjuntos(caja);
try { previa.checked = localStorage.getItem("pedir-foto-previa") === "1"; } catch (e) {}
previa.addEventListener("change", () => { try { localStorage.setItem("pedir-foto-previa", previa.checked ? "1" : "0"); } catch (e) {} area.focus(); }); // devuelve el foco al texto
const FRASE_PREVIA = " (Antes de programarlo, envíame una foto o contact sheet de cómo quedará como «propuesta» y espera mi visto bueno.)";

// Propuesta del constructor (fase 8c): foto en grande con «Adelante» y «Cambiar», sin recargar
const prop = document.createElement("div"); prop.id = "pedirProp";
prop.innerHTML = `<h3>Propuesta del constructor</h3><p data-e="texto"></p><img alt="Propuesta">
<textarea maxlength="1500" placeholder="Qué cambiarías de la propuesta… (Ctrl+V o arrastrar para adjuntar una imagen)"></textarea><div class="pedirAdj" data-e="adjProp"></div>
<div class="fila"><button data-a="ok">✅ Adelante</button><button class="sec" data-a="cambiar">✏️ Cambiar</button><button class="sec" data-a="luego">Verla luego</button></div>
<small>Intro o A: adelante · Esc o B: verla luego (T la vuelve a abrir)</small>`;
document.body.appendChild(prop);
const propArea = prop.querySelector("textarea");
prepararAdjuntos(prop);
let propuesta = null, propAbierta = false, propVista = "";
function abrirPropuesta() {
  if (!propuesta || propAbierta) return; const j = J();
  if (abierta) cerrar(); if (j && j.ventana) j.cerrarVentana(); if (j) j.congelar(true); document.exitPointerLock?.();
  prop.querySelector("[data-e=texto]").textContent = propuesta.texto || ""; const im = prop.querySelector("img");
  if (propuesta.foto) { im.style.display = ""; im.src = propuesta.foto + (propuesta.foto.includes("?") ? "&" : "?") + "m=" + encodeURIComponent(propuesta.modificado || Date.now()); } else im.style.display = "none";
  propArea.style.display = "none"; propArea.value = ""; adjuntos = []; pintarAdjuntos(); prop.querySelector("[data-a=cambiar]").textContent = "✏️ Cambiar";
  prop.style.display = "flex"; propAbierta = true;
}
function cerrarPropuesta() { if (!propAbierta) return; propAbierta = false; prop.style.display = "none"; const j = J(); if (j) j.congelar(false); }
async function responderPropuesta(aprobada) {
  if (!propuesta || !pendiente) return;
  if (!aprobada && propArea.style.display === "none") { propArea.style.display = "block"; prop.querySelector("[data-a=cambiar]").textContent = "✏️ Enviar cambios"; setTimeout(() => propArea.focus(), 0); return; }
  const imagenes = aprobada ? [] : adjuntos.slice(), texto = aprobada ? "" : (propArea.value.trim() || (imagenes.length ? "(mira la imagen adjunta)" : "")); if (!aprobada && !texto) { propArea.focus(); return; }
  try {
    const r = await fetch(`${API}/${pendiente}/respuesta`, { method: "POST", headers: cabeceras(), body: JSON.stringify({ aprobada, texto, ...(imagenes.length ? { imagenes } : {}) }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || `el servidor respondió ${r.status}`); }
    propuesta = null; cerrarPropuesta(); etiqueta(aprobada ? "✅ Propuesta aprobada: el constructor la está programando…" : "✏️ Cambios enviados: esperando otra propuesta…");
  } catch (e) { etiqueta("✉ No se pudo responder a la propuesta: " + e.message, true, 8000); }
}
prop.querySelector("[data-a=ok]").onclick = () => responderPropuesta(true);
prop.querySelector("[data-a=cambiar]").onclick = () => responderPropuesta(false);
prop.querySelector("[data-a=luego]").onclick = () => { cerrarPropuesta(); etiqueta("📷 Propuesta pendiente: pulsa T para verla"); };
prop.addEventListener("mousedown", (e) => e.stopPropagation());

let abierta = false, pendiente = null, temporizador = null, ocultarT = null;

// Imágenes adjuntas (fase 8d): se pegan con Ctrl+V o se arrastran a la caja; van como data URL en el campo «imagenes» del mensaje.
// Límites del servidor: 3 por mensaje, PNG/JPEG/WebP, 4 MB cada una.
const MAX_IMG = 3, MAX_BYTES = 4 * 1024 * 1024, TIPOS = ["image/png", "image/jpeg", "image/webp"];
let adjuntos = [];
function pintarAdjuntos() {
  for (const c of document.querySelectorAll(".pedirAdj")) {
    c.innerHTML = "";
    adjuntos.forEach((a, i) => { const sp = document.createElement("span"), im = document.createElement("img"), b = document.createElement("button"); im.src = a; im.alt = "Imagen adjunta " + (i + 1); b.textContent = "✕"; b.title = "Quitar";
      b.onclick = (e) => { e.preventDefault(); adjuntos.splice(i, 1); pintarAdjuntos(); (propAbierta ? propArea : area).focus(); /* devuelve el foco al texto */ }; sp.append(im, b); c.appendChild(sp); });
  }
}
function adjuntar(ficheros) {
  for (const f of ficheros) {
    if (!f || !f.type || !f.type.startsWith("image/")) continue;
    if (!TIPOS.includes(f.type)) { etiqueta("🖼 Solo se pueden adjuntar imágenes PNG, JPEG o WebP", true, 6000); continue; }
    if (f.size > MAX_BYTES) { etiqueta(`🖼 La imagen pesa ${(f.size / 1048576).toFixed(1).replace(".", ",")} MB (máximo 4 MB)`, true, 6000); continue; }
    if (adjuntos.length >= MAX_IMG) { etiqueta(`🖼 Como máximo ${MAX_IMG} imágenes por mensaje`, true, 6000); break; }
    const r = new FileReader(); r.onload = () => { if (adjuntos.length < MAX_IMG) { adjuntos.push(r.result); pintarAdjuntos(); } }; r.readAsDataURL(f);
  }
}
function prepararAdjuntos(zona) {
  zona.addEventListener("paste", (e) => { const fs = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith("image/")); if (fs.length) { e.preventDefault(); adjuntar(fs); } });
  zona.addEventListener("dragover", (e) => { e.preventDefault(); zona.classList.add("pedirSoltar"); });
  zona.addEventListener("dragleave", () => zona.classList.remove("pedirSoltar"));
  zona.addEventListener("drop", (e) => { e.preventDefault(); zona.classList.remove("pedirSoltar"); adjuntar([...(e.dataTransfer?.files || [])]); });
}
function etiqueta(texto, error = false, dur = 0) {
  etq.textContent = texto; etq.classList.toggle("error", error); etq.style.opacity = texto ? 1 : 0;
  clearTimeout(ocultarT); if (dur) ocultarT = setTimeout(() => { etq.style.opacity = 0; }, dur);
}
// Ideas apuntadas (fase 9p): la T funciona siempre. Si el constructor está ocupado, la idea se apunta en el servidor
// (POST /ideas) y, cuando queda libre, se envían todas juntas (POST /ideas/enviar, que devuelve un req_id como el de un mensaje).
const API_IDEAS = `/api/juegos/${ID}/ideas`;
let nIdeas = 0, ocupado = null, ideasOk = false, ideas = [];
const modoApuntar = () => ocupado != null || !!pendiente;
async function consultarIdeas() {
  try { const r = await fetch(API_IDEAS, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); const d = await r.json();
    ideas = Array.isArray(d.ideas) ? d.ideas : []; nIdeas = Array.isArray(d.ideas) ? d.ideas.length : (Number(d.ideas) || 0); ocupado = d.ocupado ?? null; ideasOk = true; } catch (e) { ideasOk = false; ocupado = null; }
  pintarIdeas();
}
function pintarIdeas() {
  const libre = !modoApuntar(), plural = nIdeas === 1 ? "idea" : "ideas";
  // La etiqueta ya no envía al pulsarla: abre la caja con la lista de ideas apuntadas, para repasarlas antes de mandarlas (petición del usuario).
  etqIdeas.style.display = nIdeas ? "block" : "none"; etqIdeas.classList.toggle("hay", nIdeas > 0); etqIdeas.classList.toggle("enviar", libre && nIdeas > 0);
  etqIdeas.textContent = !nIdeas ? "" : `📝 ${nIdeas} ${plural} ${nIdeas === 1 ? "apuntada" : "apuntadas"} · clic o T para ${libre ? "revisar y enviar" : "revisar"}`;
  const lista = caja.querySelector("#pedirLista"), ol = lista.querySelector("ol"); lista.style.display = nIdeas ? "block" : "none";
  lista.querySelector("h4").textContent = nIdeas === 1 ? "Tu idea apuntada" : `Tus ${nIdeas} ideas apuntadas`;
  const firma = JSON.stringify(ideas.map(i => [i.t, i.texto]));
  if (ol.dataset.firma !== firma && !ol.querySelector("textarea")) { ol.dataset.firma = firma; ol.textContent = "";   // no se repinta mientras se edita una idea
    for (const i of ideas) { const li = document.createElement("li"), tx = document.createElement("span"); tx.textContent = i.texto || "(sin texto)"; li.appendChild(tx);
      const sm = document.createElement("small"), n = (i.adjuntos || []).length, c = i.contexto || {}, hayLugar = Number.isFinite(c.x) && Number.isFinite(c.z);
      let hora = ""; try { hora = new Date(i.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) {}
      sm.textContent = [i.version, hora, n ? (n === 1 ? "1 imagen" : n + " imágenes") : "", hayLugar ? `en (${c.x}, ${c.z})${c.bioma ? " · " + c.bioma : ""}` : ""].filter(Boolean).join(" · "); li.appendChild(sm);
      const acc = document.createElement("div"); acc.className = "acc"; const boton = (t, titulo, f) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.title = titulo; b.onclick = f; acc.appendChild(b); return b; };
      if (hayLugar) boton(c.yaw != null ? "📍 Ir allí" : "📍 Ir allí (sin cámara)", c.yaw != null ? "Te lleva al sitio y pone la cámara como estaba" : "Te lleva al sitio (esta idea no guardó hacia dónde mirabas)", () => irAIdea(i));
      boton("✏ Editar", "Cambiar el texto de esta idea", () => editarIdea(i, li, tx, acc));
      boton("🗑 Borrar", "Quitar esta idea de la lista", () => cambiarIdea("borrar", { t: i.t }, "🗑 Idea borrada"));
      li.appendChild(acc); ol.appendChild(li); } }
  caja.querySelector("[data-e=ocupado]").style.display = libre ? "none" : "block";
  caja.querySelector("[data-a=enviar]").textContent = libre ? "Enviar" : "📝 Apuntar";
  const b = caja.querySelector("[data-a=enviarIdeas]"); b.style.display = libre && nIdeas > 0 ? "block" : "none"; b.textContent = `📨 Enviar ${nIdeas === 1 ? "la idea apuntada" : "las " + nIdeas + " ideas apuntadas"}`;
}
async function apuntarIdea(texto, imagenes) {
  try {
    const r = await fetch(API_IDEAS, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version: VERSION, texto, contexto: contexto(), ...(imagenes.length ? { imagenes } : {}) }) });
    const d = await r.json().catch(() => ({})); if (!r.ok || d.error) throw new Error(d.error || `el servidor respondió ${r.status}`);
    area.value = ""; adjuntos = []; pintarAdjuntos(); etiqueta("📝 Idea apuntada: la mandas cuando el constructor quede libre", false, 5000); await consultarIdeas();
  } catch (e) { etiqueta("📝 No se pudo apuntar la idea: " + e.message + " (el texto sigue en la caja)", true, 8000); }
}
// Repasar las ideas (petición del usuario): ir al sitio donde se apuntó, corregir el texto o borrarla.
function irAIdea(i) {
  const j = J(), c = i.contexto || {}; cerrar(); j.teletransportar(c.x, c.z);
  if (c.yaw != null) { j.camara.yaw = c.yaw; if (c.pitch != null) j.camara.pitch = c.pitch; if (j.jugador) j.jugador.rot = c.yaw; }
  etiqueta(`📍 Estás donde apuntaste: «${(i.texto || "").slice(0, 60)}${(i.texto || "").length > 60 ? "…" : ""}»` + (c.yaw != null ? "" : " · esta idea es anterior y no guardó hacia dónde mirabas"), false, 7000);
}
function editarIdea(i, li, tx, acc) {
  if (li.querySelector("textarea")) return;
  const ta = document.createElement("textarea"); ta.maxLength = 1500; ta.value = i.texto || ""; ta.className = "editarIdea"; tx.style.display = "none"; acc.style.display = "none"; li.insertBefore(ta, tx);
  const fila = document.createElement("div"); fila.className = "acc"; const fin = () => { ta.remove(); fila.remove(); tx.style.display = ""; acc.style.display = ""; };
  const guardar = async () => { const t = ta.value.trim(); if (!t) { ta.focus(); return; } if (t === i.texto) { fin(); return; } if (await cambiarIdea("editar", { t: i.t, texto: t }, "✏ Idea corregida")) { fin(); pintarIdeas(); } };
  for (const [txt, f] of [["Guardar", guardar], ["Cancelar", fin]]) { const b = document.createElement("button"); b.type = "button"; b.textContent = txt; b.onclick = f; fila.appendChild(b); }
  li.appendChild(fila); ta.guardar = guardar; ta.cancelar = fin; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
}
async function cambiarIdea(que, cuerpo, hecho) {
  try {
    const r = await fetch(`${API_IDEAS}/${que}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 404 || r.status === 405) throw new Error(d.error || `el servidor aún no permite ${que} ideas`);
    if (!r.ok || d.error) throw new Error(d.error || `el servidor respondió ${r.status}`);
    etiqueta(hecho, false, 4000); caja.querySelector("#pedirLista ol").dataset.firma = ""; await consultarIdeas(); return true;
  } catch (e) { etiqueta(`No se pudo ${que} la idea: ${e.message}`, true, 8000); return false; }
}
async function enviarIdeas() {
  if (!nIdeas || modoApuntar()) return; if (abierta) cerrar();
  try {
    const r = await fetch(API_IDEAS + "/enviar", { method: "POST", headers: cabeceras(), body: JSON.stringify({ version: VERSION }) });
    const d = await r.json().catch(() => ({})); if (!r.ok || !d.req_id) throw new Error(d.error || d.texto || `el servidor respondió ${r.status}`);
    nIdeas = 0; seguir(d.req_id); pintarIdeas(); etiqueta("📨 Ideas enviadas: esperando al constructor…");
  } catch (e) { etiqueta("📨 No se pudieron enviar las ideas: " + e.message, true, 8000); consultarIdeas(); }
}
etqIdeas.addEventListener("mousedown", (e) => { e.stopPropagation(); e.preventDefault(); abrir(); });
setInterval(() => { if (nIdeas || abierta) consultarIdeas(); }, 10000); consultarIdeas();

function abrir() {
  const j = J(); if (abierta || propAbierta || !j || j.estado !== "jugando") return;
  if (propuesta) { abrirPropuesta(); return; }
  if (j.ventana) j.cerrarVentana();
  j.congelar(true); document.exitPointerLock?.(); // pausa sin menú y suelta el puntero antes de abrir la caja
  abierta = true; caja.style.display = "block"; pintarIdeas(); consultarIdeas(); setTimeout(() => area.focus(), 0); // lo escrito antes se conserva: Esc no lo borra
}
function cerrar() { if (!abierta) return; abierta = false; caja.style.display = "none"; area.blur(); J().congelar(false); }
function contexto() {
  const j = J(), p = j.jugador; if (!p) return {};
  const r2 = (v) => Math.round(v * 100) / 100;   // con hacia dónde se miraba, para poder volver al sitio exacto desde la lista de ideas
  return { x: Math.round(p.pos.x), z: Math.round(p.pos.z), y: r2(p.pos.y), yaw: r2(j.camara.yaw), pitch: r2(j.camara.pitch), bioma: j.bioma(p.pos.x, p.pos.z), nivel: p.nivel, vida: Math.round(p.vida), reliquias: [...p.reliquias], lugares: Object.keys(p.lugares).length, control: j.ultimoControl, ayuda: j.textoAyuda || "", opciones: window.opcionesJuego ? { ...window.opcionesJuego } : null };
}
async function enviar() {
  const imagenes = adjuntos.slice(), texto = area.value.trim() || (imagenes.length ? "(mira la imagen adjunta)" : ""); if (!texto) { area.focus(); return; }
  if (modoApuntar()) { cerrar(); return apuntarIdea(texto + (previa.checked ? FRASE_PREVIA : ""), imagenes); }
  cerrar(); area.value = ""; adjuntos = []; pintarAdjuntos(); return enviarTexto(texto + (previa.checked ? FRASE_PREVIA : ""), imagenes);
}
// Envía un texto al constructor sin pasar por la caja (lo usa también el menú de Opciones)
async function enviarTexto(texto, imagenes = []) {
  if (pendiente) { etiqueta("✉ Aún hay un cambio en curso; espera a que termine", false, 3500); return; }
  const ctx = contexto(); etiqueta("✉ Enviando al constructor…");
  try {
    const r = await fetch(API, { method: "POST", headers: cabeceras(), body: JSON.stringify({ version: VERSION, texto, contexto: ctx, ...(imagenes.length ? { imagenes } : {}) }) });
    const d = await r.json().catch(() => ({}));
    if (d.apuntada) { etiqueta("📝 " + (d.aviso || "Tu mensaje se ha guardado como idea."), false, 8000); consultarIdeas(); return; }   // sin token válido en el juego público
    if (!r.ok || !d.req_id) throw new Error(d.error || d.texto || `el servidor respondió ${r.status}`);
    seguir(d.req_id); etiqueta("✉ Enviado: esperando al constructor…");
  } catch (e) { etiqueta("✉ No se pudo enviar: " + e.message, true, 8000); }
}
// Sigue una petición abierta; se recuerda en sessionStorage para retomarla si la página se recarga
function seguir(id) { pendiente = id; try { sessionStorage.setItem(CLAVE + "-pendiente", id); } catch (e) {} clearInterval(temporizador); temporizador = setInterval(consultar, 3000); }
async function consultar() {
  if (!pendiente) return;
  try {
    const r = await fetch(`${API}/${pendiente}`, { cache: "no-store" }); if (!r.ok) throw new Error(`el servidor respondió ${r.status}`);
    const d = await r.json(), est = (d.estado || "").toLowerCase(), t = d.texto ? ": " + d.texto : "";
    if (est === "hecho" && d.sin_cambios === true) { fin(); etiqueta("💬 " + (d.texto || "El constructor ha contestado sin cambiar nada."), false, 12000); }   // fase 11c: respuesta sin cambios, no se recarga
    else if (est === "hecho") { fin(); etiqueta("✔ Cambio hecho" + t + " · recargando…"); guardarYRecargar(d.texto || ""); }
    else if (est === "error") { fin(); etiqueta("✉ El cambio no se pudo hacer" + t, true, 12000); }
    else if (est === "propuesta") { const k = (d.modificado || "") + "|" + (d.foto || "") + "|" + (d.texto || "");
      if (k !== propVista) { propVista = k; propuesta = { texto: d.texto || "", foto: d.foto || null, modificado: d.modificado }; etiqueta("📷 El constructor te envía una propuesta"); abrirPropuesta(); } }
    else { if (est === "en curso") propVista = ""; etiqueta((est === "en curso" ? "🔨 En curso" : "✉ Enviado") + t); }
  } catch (e) { etiqueta("✉ Sin respuesta del servidor (" + e.message + "); reintentando…", true); }
}
function fin() { setTimeout(consultarIdeas, 500); pendiente = null; propuesta = null; cerrarPropuesta(); clearInterval(temporizador); try { sessionStorage.removeItem(CLAVE + "-pendiente"); } catch (e) {} }
function guardarYRecargar(texto) {
  try { const j = J(); if (j.jugador && (j.estado === "jugando" || j.estado === "pausa")) sessionStorage.setItem(CLAVE, JSON.stringify({ partida: j.guardarPartida(), texto })); } catch (e) {}
  setTimeout(() => location.reload(), 900);
}
// Al cargar: si hay una partida guardada por un cambio, se entra directamente y se recupera
(function recuperar() {
  let g = null; try { g = JSON.parse(sessionStorage.getItem(CLAVE) || "null"); } catch (e) {}
  if (!g) return;
  const esperar = setInterval(() => {
    const j = J(); if (!j || j.estado !== "titulo") return;
    clearInterval(esperar); sessionStorage.removeItem(CLAVE);
    const auto = /\[pedir:\s*([^\]]+)\]/.exec(g.texto || ""), limpio = (g.texto || "").replace(/\s*\[pedir:[^\]]*\]/, "");
    try { j.empezar(); j.cargarPartida(g.partida); etiqueta("✔ Cambio aplicado" + (limpio ? ": " + limpio : "") + " · partida recuperada", false, 9000);
      if (auto) setTimeout(() => enviarTexto(auto[1].trim()), 2500); } // el constructor pide que el juego le reclame algo (p. ej. una propuesta pendiente)
    catch (e) { etiqueta("El cambio está aplicado, pero no se pudo recuperar la partida", true, 9000); }
  }, 200);
})();

// Si la página se recargó con una petición abierta, se retoma
try { const id = sessionStorage.getItem(CLAVE + "-pendiente"); if (id) { seguir(id); etiqueta("✉ Retomando la petición en curso…"); } } catch (e) {}

// Teclado: T abre; con la caja abierta, las teclas no llegan al juego
addEventListener("keydown", (e) => {
  if (propAbierta) {
    e.stopImmediatePropagation(); const escribiendo = document.activeElement === propArea;
    if (e.code === "Escape") { e.preventDefault(); cerrarPropuesta(); etiqueta("📷 Propuesta pendiente: pulsa T para verla"); }
    else if (e.code === "Enter" && !e.shiftKey) { e.preventDefault(); responderPropuesta(!escribiendo && propArea.style.display === "none"); }
    return;
  }
  if (abierta) {
    e.stopImmediatePropagation();
    const ed = document.activeElement && document.activeElement.classList.contains("editarIdea") ? document.activeElement : null;   // editando una idea apuntada
    if (document.activeElement === campoToken) { if (e.code === "Escape" || e.code === "Enter") { e.preventDefault(); area.focus(); } return; }   // escribiendo el token: Intro no envía
    if (ed) { if (e.code === "Escape") { e.preventDefault(); ed.cancelar(); } else if (e.code === "Enter" && !e.shiftKey) { e.preventDefault(); ed.guardar(); } return; }
    if (e.code === "Escape") { e.preventDefault(); cerrar(); }
    else if (e.code === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); }
    return;
  }
  if (e.code === "KeyT" && !e.ctrlKey && !e.altKey && !e.metaKey && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); abrir(); }
}, true);
addEventListener("keyup", (e) => { if (abierta || propAbierta) e.stopImmediatePropagation(); }, true);
caja.addEventListener("mousedown", (e) => e.stopPropagation());
caja.querySelector("[data-a=enviar]").onclick = enviar; caja.querySelector("[data-a=cancelar]").onclick = cerrar; caja.querySelector("[data-a=enviarIdeas]").onclick = enviarIdeas;

// Mando: Select mantenido 0,8 s abre la caja; con ella abierta, B cancela y Start envía (el texto se escribe con el teclado)
let selT = 0, prev = [];
(function mando() {
  requestAnimationFrame(mando);
  const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean); if (!p) return;
  const b = p.buttons.map(x => !!(x && (x.pressed || x.value > 0.6)));
  if (b[8]) { selT += 1 / 60; if (selT > 0.8 && selT < 5 && !abierta) { selT = 5; abrir(); } } else selT = 0;
  if (propAbierta) { if (b[0] && !prev[0]) responderPropuesta(true); else if (b[1] && !prev[1]) { cerrarPropuesta(); etiqueta("📷 Propuesta pendiente: pulsa T para verla"); } }
  else if (abierta) { if (b[1] && !prev[1]) cerrar(); else if (b[9] && !prev[9]) enviar(); }
  prev = b;
})();

window.pedirCambio = { abrir, cerrar, enviarTexto, get propuesta() { return propuesta; }, get propuestaAbierta() { return propAbierta; }, get abierta() { return abierta; }, get pendiente() { return pendiente; }, get ideas() { return nIdeas; }, get listaIdeas() { return ideas; }, get conToken() { return !!leerToken(); }, get ocupado() { return ocupado; }, enviarIdeas, consultarIdeas };
