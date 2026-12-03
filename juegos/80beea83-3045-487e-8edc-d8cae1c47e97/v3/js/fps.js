// Medidor de fps (petición del usuario): abajo a la derecha, junto al botón de sonido. Cifra y gráfica de área de los últimos
// 12 segundos: verde mientras va a MIN fps o más; los tramos por debajo se pintan en rojo. No recibe clics.
const MIN = 30, N = 120, TOPE = 75, W = 168, H = 58;
const c = document.createElement("canvas"), dpr = Math.min(2, window.devicePixelRatio || 1);
c.id = "medidorFps"; c.width = W * dpr; c.height = H * dpr;
c.style.cssText = `position:fixed; right:72px; bottom:14px; width:${W}px; height:${H}px; z-index:40; pointer-events:none; display:none;`;
document.body.appendChild(c);
const g = c.getContext("2d"), hist = [];
let previo = performance.now(), cuenta = 0, acum = 0, ultimo = 60;
function pintar() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  g.fillStyle = "rgba(16,26,44,.88)"; g.strokeStyle = "#1f5366"; g.lineWidth = 2; g.beginPath(); g.roundRect(1, 1, W - 2, H - 2, 8); g.fill(); g.stroke();
  const gx = 8, gy = 22, gw = W - 16, gh = H - 30, paso = gw / (N - 1), y = (v) => gy + gh - gh * Math.min(v, TOPE) / TOPE, x0 = gx + (N - hist.length) * paso;
  for (let i = 0; i < hist.length - 1; i++) { const a = hist[i], b = hist[i + 1];
    g.fillStyle = Math.min(a, b) >= MIN ? "rgba(88,196,110,.92)" : "rgba(224,72,60,.95)";
    g.beginPath(); g.moveTo(x0 + i * paso, gy + gh); g.lineTo(x0 + i * paso, y(a)); g.lineTo(x0 + (i + 1) * paso + 0.5, y(b)); g.lineTo(x0 + (i + 1) * paso + 0.5, gy + gh); g.closePath(); g.fill(); }
  g.strokeStyle = "rgba(233,205,155,.65)"; g.lineWidth = 1; g.beginPath(); g.moveTo(gx, y(MIN)); g.lineTo(gx + gw, y(MIN)); g.stroke();
  g.font = '600 15px "Trebuchet MS", sans-serif'; g.textBaseline = "top"; g.fillStyle = ultimo >= MIN ? "#8ce696" : "#ff826e"; g.fillText(`${Math.round(ultimo)} fps`, 10, 4);
  g.font = '11px "Trebuchet MS", sans-serif'; g.fillStyle = "#9fb0b8"; g.textAlign = "right"; g.fillText(`mín ${MIN}`, W - 10, 7); g.textAlign = "left";
}
(function paso() {
  requestAnimationFrame(paso);
  const ahora = performance.now(), dt = ahora - previo; previo = ahora; cuenta++; acum += dt;
  const j = window.juego, visible = !!j && (j.estado === "jugando" || j.estado === "pausa");
  c.style.display = visible ? "block" : "none";
  if (acum >= 100) { ultimo = 1000 * cuenta / acum; cuenta = 0; acum = 0; if (visible) { hist.push(ultimo); if (hist.length > N) hist.shift(); pintar(); } }
})();
window.medidorFps = { get fps() { return ultimo; }, get muestras() { return hist.length; }, get minimo() { return MIN; }, get rojo() { return hist.some(v => v < MIN); } };
