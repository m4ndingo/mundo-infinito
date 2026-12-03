// Iconos 2D dibujados por código (contorno oscuro, dos tonos y brillo, como la hoja del juego).
const T = "#1b2135";
function trazo(c, fill, w = 3) { c.fillStyle = fill; c.fill(); c.lineWidth = w; c.strokeStyle = T; c.stroke(); }
function brillo(c, x, y, r) { c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(x, y, r, r * 0.55, -0.6, 0, Math.PI * 2); c.fill(); }
function poli(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); }

export const NOMBRES = {
  madera: "Madera", fibra: "Fibra", piedra: "Piedra de ruina", cristal: "Cristal luminoso", esencia: "Esencia", tonico: "Tónico",
  mapa: "Mapa incompleto", brujula: "Brújula dorada", diario: "Diario del explorador", cantimplora: "Cantimplora", botas: "Botas de viajero",
  gema: "Gema de luz", reliquia: "Reliquia", ruina: "Ruina", santuario: "Santuario", campamento: "Campamento", cueva: "Cueva",
};

export function icono(canvas, tipo, px = 44) {
  const dpr = window.devicePixelRatio || 1; canvas.width = canvas.height = Math.round(px * dpr);
  const c = canvas.getContext("2d"); c.setTransform(dpr * px / 64, 0, 0, dpr * px / 64, 0, 0); c.clearRect(0, 0, 64, 64);
  c.lineJoin = "round"; c.lineCap = "round";
  switch (tipo) {
    case "gema": {
      const g = c.createRadialGradient(32, 30, 2, 32, 32, 24); g.addColorStop(0, "#fffbe0"); g.addColorStop(0.5, "#f2d060"); g.addColorStop(1, "#d9a63a");
      poli(c, [[32, 4], [50, 32], [32, 60], [14, 32]]); trazo(c, g); poli(c, [[32, 4], [50, 32], [32, 32]]); c.fillStyle = "rgba(255,255,255,.35)"; c.fill();
      poli(c, [[32, 4], [50, 32], [32, 60], [14, 32]]); c.lineWidth = 3; c.strokeStyle = T; c.stroke(); break; }
    case "piedra":
      poli(c, [[10, 46], [18, 22], [34, 12], [52, 24], [56, 46], [34, 56]]); trazo(c, "#7d8c86");
      poli(c, [[34, 12], [52, 24], [56, 46], [34, 56], [34, 30]]); c.fillStyle = "#566a66"; c.fill();
      poli(c, [[10, 46], [18, 22], [34, 12], [52, 24], [56, 46], [34, 56]]); c.lineWidth = 3; c.strokeStyle = T; c.stroke(); break;
    case "tonico":
      c.beginPath(); c.arc(32, 40, 18, 0, Math.PI * 2); trazo(c, "#3d8d9b"); c.beginPath(); c.rect(26, 8, 12, 16); trazo(c, "#d8e0e8");
      c.beginPath(); c.rect(24, 4, 16, 6); trazo(c, "#8a6a44", 2.5); c.fillStyle = "#7fe0e8"; c.beginPath(); c.arc(32, 44, 12, 0, Math.PI); c.fill(); brillo(c, 25, 33, 5); break;
    case "reliquia": {
      const g = c.createRadialGradient(28, 26, 2, 32, 32, 26); g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#7ab8e0"); g.addColorStop(1, "#3d6fb0");
      poli(c, [[32, 4], [54, 26], [46, 58], [18, 58], [10, 26]]); trazo(c, g); poli(c, [[32, 4], [54, 26], [32, 34]]); c.fillStyle = "rgba(255,255,255,.4)"; c.fill();
      poli(c, [[32, 4], [54, 26], [46, 58], [18, 58], [10, 26]]); c.lineWidth = 3; c.strokeStyle = T; c.stroke(); break; }
    // Iconos del mapa
    case "ruina":
      c.beginPath(); c.rect(10, 18, 8, 38); trazo(c, "#8a968c"); c.beginPath(); c.rect(46, 18, 8, 38); trazo(c, "#8a968c"); c.beginPath(); c.rect(6, 10, 52, 10); trazo(c, "#a4aea4"); break;
    case "santuario":
      poli(c, [[32, 4], [40, 24], [60, 32], [40, 40], [32, 60], [24, 40], [4, 32], [24, 24]]); trazo(c, "#7fe0e8"); break;
    case "campamento":
      poli(c, [[32, 8], [58, 54], [6, 54]]); trazo(c, "#e9cd9b"); poli(c, [[32, 28], [42, 54], [22, 54]]); c.fillStyle = "#402e23"; c.fill(); break;
    case "cueva":
      c.beginPath(); c.moveTo(6, 56); c.quadraticCurveTo(32, -14, 58, 56); c.closePath(); trazo(c, "#695844"); c.beginPath(); c.moveTo(20, 56); c.quadraticCurveTo(32, 16, 44, 56); c.closePath(); c.fillStyle = "#0d1b28"; c.fill(); break;
    case "madera":
      c.save(); c.translate(32, 34); c.rotate(-0.4);
      c.beginPath(); c.rect(-22, -9, 40, 18); trazo(c, "#8a5a34");
      c.fillStyle = "#6a4426"; c.fillRect(-20, 2, 36, 5);
      c.beginPath(); c.ellipse(18, 0, 6, 9, 0, 0, Math.PI * 2); trazo(c, "#d8b07a");
      c.beginPath(); c.ellipse(18, 0, 2.5, 4, 0, 0, Math.PI * 2); c.strokeStyle = "#8a5a34"; c.lineWidth = 1.5; c.stroke(); c.restore(); break;
    case "cristal":
      poli(c, [[32, 4], [46, 22], [40, 58], [24, 58], [18, 22]]); trazo(c, "#c8b4f0");
      poli(c, [[32, 4], [46, 22], [32, 30]]); c.fillStyle = "#e8dcff"; c.fill(); poli(c, [[32, 30], [40, 58], [24, 58]]); c.fillStyle = "#9a80d8"; c.fill();
      poli(c, [[32, 4], [46, 22], [40, 58], [24, 58], [18, 22]]); c.lineWidth = 3; c.strokeStyle = T; c.stroke(); break;
    case "fibra":
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(20 + i * 6, 58); c.quadraticCurveTo(16 + i * 8, 30, 26 + i * 5, 6); c.lineWidth = 7; c.strokeStyle = T; c.stroke(); c.lineWidth = 4; c.strokeStyle = i % 2 ? "#6a8a3a" : "#5ff0c8"; c.stroke(); }
      c.beginPath(); c.rect(18, 36, 30, 7); trazo(c, "#a07a4a", 2.5); break;
    case "concha":
      c.beginPath(); c.moveTo(32, 56); c.lineTo(8, 26); c.quadraticCurveTo(32, -4, 56, 26); c.closePath(); trazo(c, "#f0c8b0");
      c.strokeStyle = "#c08870"; c.lineWidth = 2; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(32, 54); c.lineTo(32 + i * 10, 14 + Math.abs(i) * 3); c.stroke(); }
      c.beginPath(); c.rect(26, 52, 12, 7); trazo(c, "#e8a890", 2.5); break;
    case "esencia": {
      const g = c.createRadialGradient(28, 26, 2, 32, 32, 24); g.addColorStop(0, "#ffffff"); g.addColorStop(0.4, "#7ff0d0"); g.addColorStop(1, "#19bd9b");
      c.beginPath(); c.arc(32, 32, 20, 0, Math.PI * 2); trazo(c, g); brillo(c, 25, 24, 6);
      c.strokeStyle = "#e0fff6"; c.lineWidth = 2; c.beginPath(); c.arc(32, 32, 11, 0.5, 4); c.stroke(); break; }
    case "moneda":
      c.beginPath(); c.ellipse(32, 34, 20, 20, 0, 0, Math.PI * 2); trazo(c, "#c07a3a");
      c.beginPath(); c.ellipse(32, 34, 13, 13, 0, 0, Math.PI * 2); c.strokeStyle = "#8a5226"; c.lineWidth = 2.5; c.stroke(); brillo(c, 24, 25, 5); break;
    case "pocion":
      c.beginPath(); c.arc(32, 40, 18, 0, Math.PI * 2); trazo(c, "#c0382a"); c.beginPath(); c.rect(26, 8, 12, 16); trazo(c, "#d8e0e8");
      c.beginPath(); c.rect(24, 4, 16, 6); trazo(c, "#8a5a34", 2.5); c.fillStyle = "#e05a44"; c.beginPath(); c.arc(32, 44, 12, 0, Math.PI); c.fill(); brillo(c, 25, 33, 5); break;
    case "mapa":
      poli(c, [[6, 14], [22, 8], [42, 14], [58, 8], [58, 52], [42, 58], [22, 52], [6, 58]]); trazo(c, "#e6d2a2");
      c.fillStyle = "#c8a870"; poli(c, [[22, 8], [42, 14], [42, 58], [22, 52]]); c.fill();
      c.strokeStyle = "#8a5a34"; c.lineWidth = 2; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(12, 44); c.quadraticCurveTo(30, 20, 48, 30); c.stroke(); c.setLineDash([]);
      c.strokeStyle = "#c0382a"; c.lineWidth = 3; c.beginPath(); c.moveTo(45, 26); c.lineTo(51, 34); c.moveTo(51, 26); c.lineTo(45, 34); c.stroke();
      poli(c, [[6, 14], [22, 8], [42, 14], [58, 8], [58, 52], [42, 58], [22, 52], [6, 58]]); c.lineWidth = 3; c.strokeStyle = T; c.stroke(); break;
    case "brujula": {
      c.beginPath(); c.arc(32, 36, 22, 0, Math.PI * 2); trazo(c, "#d9a63a"); c.beginPath(); c.arc(32, 8, 5, 0, Math.PI * 2); c.lineWidth = 3; c.stroke();
      const g = c.createRadialGradient(32, 36, 2, 32, 36, 17); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#3a6ab0");
      c.beginPath(); c.arc(32, 36, 16, 0, Math.PI * 2); c.fillStyle = g; c.fill(); c.lineWidth = 2; c.stroke();
      poli(c, [[32, 22], [36, 36], [32, 50], [28, 36]]); c.fillStyle = "#f4ecd8"; c.fill(); poli(c, [[32, 22], [36, 36], [28, 36]]); c.fillStyle = "#c0392b"; c.fill(); brillo(c, 25, 28, 5); break; }
    case "diario":
      c.beginPath(); c.rect(12, 8, 40, 50); trazo(c, "#7a3e26"); c.fillStyle = "#e8dcc0"; c.fillRect(48, 11, 5, 44);
      c.beginPath(); c.rect(12, 8, 40, 50); c.lineWidth = 3; c.strokeStyle = T; c.stroke();
      poli(c, [[32, 20], [40, 33], [32, 46], [24, 33]]); trazo(c, "#d9a63a", 2); c.fillStyle = "#6a2a8a"; c.fillRect(38, 56, 5, 7); break;
    case "espada":
      c.save(); c.translate(32, 32); c.rotate(Math.PI / 4);
      c.beginPath(); c.rect(-4, -28, 8, 38); trazo(c, "#d8d0f4"); c.fillStyle = "#b0a4e0"; c.fillRect(0, -26, 3, 34);
      c.beginPath(); c.rect(-12, 10, 24, 5); trazo(c, "#c99a3a", 2.5); c.beginPath(); c.rect(-3, 15, 6, 12); trazo(c, "#4c3a35", 2.5); c.restore(); break;
    case "armadura":
      poli(c, [[16, 10], [26, 6], [32, 12], [38, 6], [48, 10], [54, 24], [46, 28], [46, 58], [18, 58], [18, 28], [10, 24]]); trazo(c, "#7a4e2e");
      c.fillStyle = "#5a361f"; c.fillRect(30, 12, 4, 46); c.beginPath(); c.rect(18, 44, 28, 6); trazo(c, "#3e2a1e", 2); break;
    case "botas":
      poli(c, [[14, 8], [32, 8], [32, 42], [52, 46], [54, 58], [12, 58]]); trazo(c, "#6a3f26");
      c.beginPath(); c.rect(12, 8, 22, 9); trazo(c, "#8a5634", 2.5); brillo(c, 20, 30, 4); break;
    case "linterna": {
      c.beginPath(); c.arc(32, 9, 6, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = T; c.stroke();
      poli(c, [[20, 16], [44, 16], [48, 22], [16, 22]]); trazo(c, "#7a8a9a", 2.5);
      const g = c.createRadialGradient(32, 38, 2, 32, 38, 16); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#40c8f0");
      poli(c, [[20, 22], [44, 22], [42, 54], [22, 54]]); trazo(c, g);
      poli(c, [[32, 28], [38, 38], [32, 48], [26, 38]]); c.fillStyle = "#e0faff"; c.fill(); poli(c, [[18, 54], [46, 54], [44, 60], [20, 60]]); trazo(c, "#7a8a9a", 2.5); break; }
    case "cantimplora":
      c.beginPath(); c.ellipse(32, 38, 20, 20, 0, 0, Math.PI * 2); trazo(c, "#5a7a4a"); c.beginPath(); c.rect(12, 34, 40, 7); trazo(c, "#8a5a34", 2.5);
      c.beginPath(); c.rect(27, 8, 10, 12); trazo(c, "#a07a4a", 2.5); brillo(c, 24, 28, 5); break;
  }
}
