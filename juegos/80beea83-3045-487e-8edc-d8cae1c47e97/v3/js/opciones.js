// Opciones del juego (tecla O): velocidad al andar y al correr, y duración de la estación (v2). main.js las lee de window.opcionesJuego.
// Los valores POR DEFECTO viven en el servidor, en `opciones.json` de la versión (los usan también las pruebas, que arrancan sin nada
// guardado en el navegador). Lo que el jugador cambia se guarda en localStorage; «Guardar como predeterminadas» escribe los
// valores actuales en `opciones.json` con PUT /api/juegos/<id>/opciones (fase 8b de Patatina).
const CLAVE = "mundo-infinito-2-opciones", DEF = { andar: 1.15, correr: 1.0, estacion: 8, gradacion: 1 }, LIM = { andar: [0.5, 6], correr: [0.5, 6], estacion: [1, 30], gradacion: [0, 1] };
const OPC = window.opcionesJuego = { ...DEF };
try { const r = await fetch("opciones.json", { cache: "no-store" }); if (r.ok) { const d = await r.json(); for (const k of Object.keys(DEF)) if (typeof d[k] === "number") DEF[k] = d[k]; Object.assign(OPC, DEF); } } catch (e) {}
window.opcionesServidor = { ...DEF };
try { Object.assign(OPC, JSON.parse(localStorage.getItem(CLAVE) || "{}")); } catch (e) {}
for (const k of Object.keys(DEF)) if (!(OPC[k] >= LIM[k][0] && OPC[k] <= LIM[k][1])) OPC[k] = DEF[k];
const J = () => window.juego, BASE = { andar: 3.8, correr: 6.2 }; // m/s con el valor 1

const css = document.createElement("style");
css.textContent = `
#opcCaja { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(460px, 90vw); z-index: 58; background: rgba(16,26,44,.96); border: 2px solid #3d8d9b; border-radius: 12px; padding: 16px 18px; color: #e9e2d0; font: 15px "Trebuchet MS", sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.5); }
#opcCaja h3 { margin: 0 0 12px; font-size: 18px; color: #8fe0e0; font-weight: 600; }
#opcCaja label { display: block; margin: 12px 0 4px; } #opcCaja label b { float: right; color: #e9cd9b; font-weight: 600; }
#opcCaja input[type=range] { width: 100%; accent-color: #58e0d8; }
#opcCaja .fila { display: flex; justify-content: space-between; align-items: center; margin-top: 16px; }
#opcCaja small { color: #9fb0b8; }
#opcCaja button { background: #e9cd9b; color: #1b2135; border: 0; border-radius: 8px; padding: 7px 16px; font: inherit; font-weight: 600; cursor: pointer; }
#opcCaja button.sec { background: transparent; color: #9fb0b8; border: 1px solid #344a5a; margin-right: 6px; }`;
document.head.appendChild(css);
const caja = document.createElement("div"); caja.id = "opcCaja"; caja.style.display = "none";
caja.innerHTML = `<h3>Opciones</h3>
<label>Velocidad al andar <b data-v="andar"></b></label><input type="range" min="0.6" max="5" step="0.05" data-k="andar">
<label>Velocidad al correr (Mayús) <b data-v="correr"></b></label><input type="range" min="0.6" max="5" step="0.05" data-k="correr">
<label>Duración de la estación <b data-v="estacion"></b></label><input type="range" min="1" max="30" step="1" data-k="estacion">
<label>Gradación de color <b data-v="gradacion"></b></label><input type="range" min="0" max="1" step="1" data-k="gradacion">
<div class="fila"><small>O o Esc: cerrar · flechas: ajustar</small><span><button class="sec" data-a="defecto">Por defecto</button><button data-a="cerrar">Cerrar</button></span></div>
<div class="fila"><small data-e="srv"></small><button class="sec" data-a="servidor">Guardar como predeterminadas</button></div>`;
document.body.appendChild(caja);
function pintar() { const igual = Object.keys(DEF).every(k => Math.abs(OPC[k] - DEF[k]) < 0.001); caja.querySelector("[data-e=srv]").textContent = igual ? "Iguales a los valores del servidor" : "Distintas de los valores del servidor"; pintarValores(); }
function pintarValores() { for (const k of Object.keys(DEF)) { caja.querySelector(`[data-k=${k}]`).value = OPC[k]; caja.querySelector(`[data-v=${k}]`).textContent = k === "estacion" ? `${OPC[k]} min` : k === "gradacion" ? (OPC[k] >= 0.5 ? "activada" : "apagada") : `${(BASE[k] * OPC[k]).toFixed(1).replace(".", ",")} m/s`; } }
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(OPC)); } catch (e) {} }
caja.querySelectorAll("input").forEach(i => i.addEventListener("input", () => { OPC[i.dataset.k] = parseFloat(i.value); pintar(); guardar(); }));
caja.querySelector("[data-a=defecto]").onclick = () => { Object.assign(OPC, DEF); pintar(); guardar(); };
caja.querySelector("[data-a=cerrar]").onclick = cerrar;
// Guardar como predeterminadas: escribe opciones.json en el servidor (fase 8b de Patatina), sin pasar por el constructor
caja.querySelector("[data-a=servidor]").onclick = async () => {
  const v = {}; for (const k of Object.keys(DEF)) v[k] = OPC[k];
  const e = caja.querySelector("[data-e=srv]"), [, id, version] = location.pathname.match(/\/juegos\/([^/]+)\/([^/]+)\//) || [];
  try {
    let token = ""; try { token = (localStorage.getItem("patatina-admin-token") || "").trim(); } catch (e2) {}   // el mismo token de la caja de la T
    const r = await fetch(`/api/juegos/${id}/opciones`, { method: "PUT", headers: { "Content-Type": "application/json", ...(token ? { "X-Admin-Token": token } : {}) }, body: JSON.stringify({ version, opciones: v }) });
    const d = await r.json().catch(() => ({})); if (!r.ok || !d.ok) throw new Error(d.error || `el servidor respondió ${r.status}`);
    Object.assign(DEF, v); window.opcionesServidor = { ...DEF }; pintar(); e.textContent = "✔ Guardadas como predeterminadas en el servidor";
  } catch (err) { e.textContent = "No se pudieron guardar: " + err.message; }
};
caja.addEventListener("mousedown", (e) => e.stopPropagation());

let abierta = false;
function abrir() {
  const j = J(); if (abierta || !j || j.estado !== "jugando" || (window.pedirCambio && window.pedirCambio.abierta)) return;
  if (j.ventana) j.cerrarVentana();
  j.congelar(true); document.exitPointerLock?.(); abierta = true; pintar(); caja.style.display = "block"; setTimeout(() => caja.querySelector("input").focus(), 0);
}
function cerrar() { if (!abierta) return; abierta = false; caja.style.display = "none"; document.activeElement && document.activeElement.blur(); J().congelar(false); }
addEventListener("keydown", (e) => {
  if (abierta) { e.stopImmediatePropagation(); if (e.code === "Escape" || e.code === "KeyO") { e.preventDefault(); cerrar(); } else if (e.code === "Tab" || e.code === "ArrowDown" || e.code === "ArrowUp") { // cambia de deslizador
      e.preventDefault(); const is = [...caja.querySelectorAll("input")], n = is.indexOf(document.activeElement); is[(n + (e.code === "ArrowUp" ? is.length - 1 : 1)) % is.length].focus(); }
    return; }
  if (e.code === "KeyO" && !e.ctrlKey && !e.altKey && !e.metaKey && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); abrir(); }
}, true);
addEventListener("keyup", (e) => { if (abierta) e.stopImmediatePropagation(); }, true);
window.opcionesMenu = { abrir, cerrar, get abierta() { return abierta; } };
