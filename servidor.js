// Servidor del juego publicado en mundo-infinito.yoire.com (fase 11a de Patatina).
// Sirve el juego estático y atiende las mismas rutas /api/juegos/... que el servidor local de Patatina (tecla T, ideas,
// propuestas con foto, opciones). Los mensajes se guardan en /data y el PUENTE (el servidor de Patatina en el PC del usuario)
// los recoge por /api/puente/... con una conexión saliente. Lo recibido nunca se ejecuta: solo se guarda y se reenvía.
// La app es privada: solo llegan aquí el usuario con sesión o el puente con el token de agente del panel.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = +(process.env.PORT || 8080);
const RAIZ = __dirname;
const DATA = process.env.DATA_DIR || "/data";
const FICH = path.join(DATA, "estado.json");
const FOTOS = path.join(DATA, "fotos");
const TOKEN_PUENTE = process.env.PUENTE_TOKEN || "";  // opcional: segunda llave para /api/puente
// ADMIN_TOKEN (variable del panel): sin ella (app privada) la T habla con el constructor; con ella (app pública) solo quien envíe
// la cabecera X-Admin-Token correcta habla con el constructor; el resto apunta su mensaje como idea.
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const iguales = (a, b) => { const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || "")); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const autorizado = (req) => !ADMIN_TOKEN || iguales(req.headers["x-admin-token"], ADMIN_TOKEN);
const CADUCA = 45 * 60 * 1000;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".mjs": "application/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".css": "text/css", ".svg": "image/svg+xml" };

fs.mkdirSync(FOTOS, { recursive: true });
let E = { mensajes: {}, ideas: {}, opciones: {}, eventos: [], puente_visto: 0 };
try { E = { ...E, ...JSON.parse(fs.readFileSync(FICH, "utf8")) }; } catch { /* primera vez */ }
const guardar = () => { fs.writeFileSync(FICH + ".tmp", JSON.stringify(E)); fs.renameSync(FICH + ".tmp", FICH); };

// ---------------------------------------------------------------- canal del puente
const oyentes = new Set();
function evento(tipo, datos) {
  const ev = { id: crypto.randomBytes(6).toString("hex"), t: Date.now(), tipo, ...datos };
  E.eventos.push(ev);
  E.eventos = E.eventos.filter((x) => !x.ack).slice(-500);
  guardar();
  for (const r of oyentes) r.write(`data: ${JSON.stringify(ev)}\n\n`);
}
const puenteConectado = () => oyentes.size > 0 || Date.now() - (E.puente_visto || 0) < 90000;

// ---------------------------------------------------------------- utilidades HTTP
function json(res, codigo, obj) {
  res.writeHead(codigo, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function leer(req, max = 20 * 1024 * 1024) {
  return new Promise((ok, mal) => {
    const trozos = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > max) { mal(new Error("Demasiado grande.")); req.destroy(); } else trozos.push(c); });
    req.on("end", () => { try { ok(trozos.length ? JSON.parse(Buffer.concat(trozos).toString("utf8")) : {}); } catch { mal(new Error("JSON no válido.")); } });
    req.on("error", mal);
  });
}
const activa = (id) => Object.values(E.mensajes).find((m) => m.juego === id &&
  (m.estado === "propuesta" || (["enviado", "en curso"].includes(m.estado) && Date.now() - m.ts < CADUCA)));
function ocupado(id) {
  const a = activa(id);
  if (a) return a.estado === "propuesta" ? "Tienes una propuesta del constructor esperando respuesta." : "El constructor está con tu mensaje anterior.";
  if (!puenteConectado()) return "El PC del constructor no está conectado ahora: tu idea se apunta y la mandas luego.";
  return null;
}
function nuevoMensaje(id, version, texto, contexto, imagenes) {
  if (!texto) throw new Error("Escribe qué quieres cambiar.");
  if (!/^v\d{1,3}$/.test(version || "")) throw new Error("Versión del juego desconocida.");
  const a = activa(id);
  if (a) throw new Error(a.estado === "propuesta" ? "Tienes una propuesta del constructor esperando tu respuesta: contéstala antes."
    : "El constructor aún está con tu mensaje anterior: espera a que termine.");
  if (imagenes && (!Array.isArray(imagenes) || imagenes.length > 3)) throw new Error("Como máximo 3 imágenes por mensaje.");
  const req = "tj" + crypto.randomBytes(5).toString("hex");
  E.mensajes[req] = { req, juego: id, version, texto: String(texto).slice(0, 20000), estado: "enviado", ts: Date.now(),
    respuesta: "", foto: null, modificado: 0 };
  evento("mensaje", { req, juego: id, version, texto: E.mensajes[req].texto, contexto: contexto || {}, imagenes: imagenes || [] });
  return req;
}

// ---------------------------------------------------------------- rutas
async function api(req, res, url) {
  const p = url.pathname;
  let m;
  // --- puente (servidor de Patatina en el PC del usuario)
  if (p.startsWith("/api/puente/")) {
    if (TOKEN_PUENTE && !iguales(req.headers["x-puente-token"], TOKEN_PUENTE)) return json(res, 401, { error: "token de puente" });
    if (!autorizado(req)) return json(res, 401, { error: "token de administrador" });  // con la app pública, el puente también lo necesita
    E.puente_visto = Date.now();
    if (p === "/api/puente/eventos") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      res.write(": hola\n\n");
      oyentes.add(res);
      const latido = setInterval(() => { res.write(": latido\n\n"); E.puente_visto = Date.now(); }, 15000);
      req.on("close", () => { clearInterval(latido); oyentes.delete(res); });
      return;
    }
    if (p === "/api/puente/pendientes") return json(res, 200, E.eventos.filter((x) => !x.ack));
    const d = await leer(req);
    if (p === "/api/puente/ack") {
      for (const ev of E.eventos) if (ev.id === d.id) ev.ack = true;
      E.eventos = E.eventos.filter((x) => !x.ack); guardar(); return json(res, 200, { ok: true });
    }
    if (p === "/api/puente/estado") {
      const x = E.mensajes[d.req_id];
      if (!x) return json(res, 404, { error: "mensaje desconocido" });
      x.estado = { fin: "hecho", error: "error", propuesta: "propuesta", progreso: "en curso" }[d.tipo] || x.estado;
      if (d.texto) x.respuesta = String(d.texto).slice(0, 4000);
      x.ts = Date.now();
      if (d.tipo === "propuesta" && typeof d.foto === "string" && d.foto.startsWith("data:image/")) {
        const b = Buffer.from(d.foto.split(",")[1] || "", "base64");
        fs.writeFileSync(path.join(FOTOS, x.req + ".png"), b);
        x.foto = `/api/fotos/${x.req}.png?t=${Date.now()}`;
      } else if (d.tipo !== "propuesta") x.foto = null;
      if (d.modificado) x.modificado = +d.modificado;
      x.sin_cambios = d.tipo === "fin" && !!d.sin_cambios;  // fase 11c: el juego no recarga
      guardar(); return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: "no encontrado" });
  }
  if ((m = p.match(/^\/api\/fotos\/(tj[0-9a-f]{10})\.png$/))) {
    const f = path.join(FOTOS, m[1] + ".png");
    if (!fs.existsSync(f)) return json(res, 404, { error: "sin foto" });
    res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" }); return fs.createReadStream(f).pipe(res);
  }
  // --- juego (mismas rutas que el servidor local de Patatina)
  if ((m = p.match(/^\/api\/juegos\/([0-9a-f-]{36})\/mensaje$/)) && req.method === "POST") {
    const d = await leer(req);
    if (!autorizado(req)) {  // sin token válido: no se habla con el constructor, la idea se guarda
      const lista = (E.ideas[m[1]] = E.ideas[m[1]] || []);
      if (lista.length >= 200) return json(res, 400, { error: "Hay demasiadas ideas guardadas." });
      lista.push({ texto: String(d.texto || "").trim().slice(0, 2000), version: d.version, t: new Date().toISOString(),
        contexto: d.contexto || {}, imagenes: [], adjuntos: [], anonima: true });
      guardar();
      return json(res, 202, { apuntada: true, aviso: "Sin token de administrador: tu mensaje se ha guardado como idea." });
    }
    return json(res, 200, { req_id: nuevoMensaje(m[1], d.version, String(d.texto || "").trim(), d.contexto, d.imagenes) });
  }
  if ((m = p.match(/^\/api\/juegos\/([0-9a-f-]{36})\/mensaje\/(tj[0-9a-f]{10})\/respuesta$/)) && req.method === "POST") {
    if (!autorizado(req)) return json(res, 403, { error: "Hace falta el token de administrador para responder al constructor." });
    const x = E.mensajes[m[2]], d = await leer(req);
    if (!x) return json(res, 404, { error: "Mensaje desconocido." });
    if (x.estado !== "propuesta") return json(res, 400, { error: "No hay ninguna propuesta esperando respuesta." });
    x.estado = "en curso"; x.ts = Date.now(); x.foto = null;
    evento("respuesta", { req: x.req, juego: m[1], aprobada: !!d.aprobada, texto: String(d.texto || "").slice(0, 1500), imagenes: d.imagenes || [] });
    return json(res, 200, { ok: true });
  }
  if ((m = p.match(/^\/api\/juegos\/([0-9a-f-]{36})\/mensaje\/(tj[0-9a-f]{10})$/))) {
    const x = E.mensajes[m[2]];
    if (!x) return json(res, 404, { error: "Mensaje desconocido." });
    return json(res, 200, { estado: x.estado, texto: x.respuesta, foto: x.estado === "propuesta" ? x.foto : null, modificado: x.modificado / 1000,
      sin_cambios: !!x.sin_cambios });
  }
  if ((m = p.match(/^\/api\/juegos\/([0-9a-f-]{36})\/ideas(\/enviar|\/reconstruir|\/borrar|\/editar|\/(\d+)\/quitar)?$/))) {
    const id = m[1], lista = (E.ideas[id] = E.ideas[id] || []);
    if (req.method === "GET" && !m[2]) return json(res, 200, { ideas: lista, ocupado: ocupado(id) });
    if (m[2] === "/borrar" || m[2] === "/editar") {  // por su marca de tiempo `t` (la posición cambia al borrar)
      const d = await leer(req), i = lista.findIndex((x) => x.t === String(d.t || ""));
      if (i < 0) return json(res, 404, { error: "Esa idea no existe." });
      if (m[2] === "/borrar") lista.splice(i, 1);
      else {
        const texto = String(d.texto || "").trim().slice(0, 2000);
        if (!texto) return json(res, 400, { error: "Escribe la idea." });
        lista[i].texto = texto;
      }
      guardar(); return json(res, 200, { ideas: lista, ocupado: ocupado(id) });
    }
    if (m[3] !== undefined) { lista.splice(+m[3], 1); guardar(); return json(res, 200, { ok: true, ideas: lista }); }
    if ((m[2] === "/reconstruir" || m[2] === "/enviar") && !autorizado(req))
      return json(res, 403, { error: "Hace falta el token de administrador para mandar las ideas al constructor." });
    if (m[2] === "/reconstruir") {
      if (!lista.length) return json(res, 400, { error: "No hay ideas apuntadas." });
      evento("ideas_reconstruir", { juego: id, ideas: lista.slice() }); E.ideas[id] = []; guardar();
      return json(res, 200, { ok: true });
    }
    if (m[2] === "/enviar") {
      if (!lista.length) return json(res, 400, { error: "No hay ideas apuntadas." });
      const o = ocupado(id);
      if (o) return json(res, 400, { error: o + " Espera o añádelas al próximo Reconstruir." });
      const version = lista.map((x) => x.version).sort((a, b) => +b.slice(1) - +a.slice(1))[0];
      const texto = `El usuario apuntó ${lista.length} ideas mientras jugaba; hazlas todas en esta versión:\n` +
        lista.map((x, i) => `${i + 1}. ${x.texto}`).join("\n");
      const imagenes = lista.flatMap((x) => x.imagenes || []).slice(0, 3);
      const r = nuevoMensaje(id, version, texto, { ideas: lista.length }, imagenes);
      E.ideas[id] = []; guardar();
      return json(res, 200, { ok: true, req_id: r });
    }
    const d = await leer(req);
    if (!String(d.texto || "").trim()) return json(res, 400, { error: "Escribe la idea." });
    if (lista.length >= 50) return json(res, 400, { error: "Ya tienes 50 ideas apuntadas: mándalas antes de apuntar más." });
    lista.push({ texto: String(d.texto).trim().slice(0, 2000), version: d.version, t: new Date().toISOString(),
      contexto: d.contexto || {}, imagenes: (d.imagenes || []).slice(0, 3), adjuntos: [] });
    guardar();
    return json(res, 200, { ok: true, n: lista.length, ocupado: ocupado(id) });
  }
  if ((m = p.match(/^\/api\/juegos\/([0-9a-f-]{36})\/opciones$/)) && ["PUT", "POST"].includes(req.method)) {
    if (!autorizado(req)) return json(res, 403, { error: "Hace falta el token de administrador para guardar las opciones." });
    const d = await leer(req, 16384);
    if (!/^v\d{1,3}$/.test(d.version || "") || typeof d.opciones !== "object" || !d.opciones || Object.keys(d.opciones).length > 200)
      return json(res, 400, { error: "Opciones no válidas." });
    for (const [k, v] of Object.entries(d.opciones))
      if (k.length > 60 || !(["number", "boolean"].includes(typeof v) || (typeof v === "string" && v.length <= 200)))
        return json(res, 400, { error: `Opción no válida: ${k.slice(0, 60)}` });
    E.opciones[`${m[1]}/${d.version}`] = d.opciones; guardar();
    evento("opciones", { juego: m[1], version: d.version, opciones: d.opciones });
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: "no encontrado" });
}

function estatico(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  // opciones guardadas desde el juego publicado (prevalecen hasta que el puente las sube al repo)
  const mo = rel.match(/^\/juegos\/([0-9a-f-]{36})\/(v\d+)\/opciones\.json$/);
  if (mo && E.opciones[`${mo[1]}/${mo[2]}`]) return json(res, 200, E.opciones[`${mo[1]}/${mo[2]}`]);
  if (rel.endsWith("/")) rel += "index.html";
  const f = path.normalize(path.join(RAIZ, rel));
  if (!f.startsWith(RAIZ + path.sep) || f.includes(`${path.sep}.git`) || path.basename(f) === "servidor.js") { res.writeHead(404); return res.end(); }
  fs.stat(f, (err, st) => {
    if (err || !st.isFile()) {
      if (!err && st.isDirectory()) { res.writeHead(301, { Location: url.pathname + "/" }); return res.end(); }
      res.writeHead(404); return res.end("no encontrado");
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream", "Content-Length": st.size,
      "Cache-Control": "no-store" });
    fs.createReadStream(f).pipe(res);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
    return estatico(req, res, url);
  } catch (e) {
    return json(res, 400, { error: e.message || String(e) });
  }
}).listen(PORT, "0.0.0.0", () => console.log(`mundo-infinito en :${PORT}`));
