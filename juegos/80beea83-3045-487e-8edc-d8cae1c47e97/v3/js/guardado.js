// Guardado automático de la partida en el navegador (localStorage): al volver al título o cerrar la página no se pierde el progreso.
// El título ofrece «Continuar» si hay una partida guardada; «Nueva partida» empieza de cero (y sustituye a la guardada al jugar).
const [, ID, VERSION] = location.pathname.match(/\/juegos\/([^/]+)\/([^/]+)\//) || [];
const CLAVE = `guardado-${ID}`; // sin la versión: la partida sigue valiendo en versiones siguientes del mismo juego
const J = () => window.juego;
function guardar(forzar = false) {
  const j = J(); if (!j || !j.jugador || !(forzar === true || j.estado === "jugando" || j.estado === "pausa") || j.jugador.vida <= 0) return;
  try { localStorage.setItem(CLAVE, JSON.stringify({ fecha: Date.now(), version: VERSION, partida: j.guardarPartida() })); } catch (e) {}
}
function leer() { try { const g = JSON.parse(localStorage.getItem(CLAVE) || "null"); return g && g.partida && g.partida.J ? g : null; } catch (e) { return null; } }
setInterval(() => guardar(), 5000);
addEventListener("beforeunload", () => guardar()); document.addEventListener("visibilitychange", () => { if (document.hidden) guardar(); });

const bJugar = document.getElementById("bJugar");
const bCont = document.createElement("button"); bCont.className = bJugar.className; bCont.id = "bContinuar"; bCont.style.display = "none";
bJugar.parentNode.insertBefore(bCont, bJugar);
const textoJugar = bJugar.textContent;
bCont.onclick = () => {
  const g = leer(), j = J(); if (!g || !j) return;
  try { j.empezar(); j.cargarPartida(g.partida); } catch (e) { console.warn("No se pudo recuperar la partida guardada: " + e.message); }
};
let previo = "";
setInterval(() => {
  const j = J(); if (!j) return;
  if ((previo === "jugando" || previo === "pausa") && j.estado === "titulo") guardar(true); // al volver al título se guarda lo último jugado
  previo = j.estado;
  if (j.estado !== "titulo") return;
  const g = leer();
  if (g) { const p = g.partida.J, rel = p.reliquias && p.reliquias.__set ? p.reliquias.__set.length : 0;
    bCont.textContent = `Continuar · nivel ${p.nivel} · ${Object.keys(p.lugares || {}).length} lugares · ${rel}/4 reliquias`; bCont.style.display = ""; bJugar.textContent = "Nueva partida"; }
  else { bCont.style.display = "none"; bJugar.textContent = textoJugar; }
}, 300);
window.guardadoJuego = { guardar, leer, borrar() { try { localStorage.removeItem(CLAVE); } catch (e) {} } };
